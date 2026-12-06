// Package r2 provides a lightweight S3-compatible (Cloudflare R2 / MinIO) client using AWS SigV4.
package r2

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	emptyPayloadSHA256    = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
	unsignedPayloadSHA256 = "UNSIGNED-PAYLOAD"
)

// ErrNotFound indicates the target object or bucket does not exist in storage.
var ErrNotFound = errors.New("storage object not found")

// Config specifies connection and signing credentials for an S3-compatible bucket.
type Config struct {
	Endpoint              string
	Region                string
	Bucket                string
	AccessKeyID           string
	SecretAccessKey       string
	PublicBaseURL         string
	ApplyPublicReadPolicy bool
	HTTPClient            *http.Client
}

// PresignedPut describes a pre-authorized browser PUT upload target.
type PresignedPut struct {
	UploadURL       string
	ObjectKey       string
	PublicURL       string
	Method          string
	RequiredHeaders map[string]string
	ExpiresAt       time.Time
}

// ObjectMeta contains verified object metadata returned by HeadObject.
type ObjectMeta struct {
	ContentType string
	SizeBytes   int64
}

// Client signs S3/R2 requests, ensures bucket readiness, and inspects uploaded objects.
type Client struct {
	endpointURL           *url.URL
	region                string
	bucket                string
	accessKeyID           string
	secretAccessKey       string
	publicBaseURL         string
	applyPublicReadPolicy bool
	httpClient            *http.Client
	now                   func() time.Time

	ensureMu    sync.Mutex
	bucketReady bool
}

// NewClient constructs a validated S3-compatible client for Cloudflare R2 or MinIO.
func NewClient(cfg Config) (*Client, error) {
	rawEndpoint := strings.TrimRight(strings.TrimSpace(cfg.Endpoint), "/")
	parsed, err := url.Parse(rawEndpoint)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return nil, fmt.Errorf("invalid S3 endpoint URL %q", cfg.Endpoint)
	}

	bucket := strings.Trim(strings.TrimSpace(cfg.Bucket), "/")
	if bucket == "" {
		return nil, errors.New("S3 bucket is required")
	}

	ak := strings.TrimSpace(cfg.AccessKeyID)
	sk := strings.TrimSpace(cfg.SecretAccessKey)
	if ak == "" || sk == "" {
		return nil, errors.New("S3 access key credentials are required")
	}

	region := strings.TrimSpace(cfg.Region)
	if region == "" || region == "auto" {
		region = "us-east-1"
	}

	publicBase := strings.TrimRight(strings.TrimSpace(cfg.PublicBaseURL), "/")
	if publicBase == "" {
		publicBase = rawEndpoint + "/" + bucket
	}

	httpClient := cfg.HTTPClient
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 10 * time.Second}
	}

	return &Client{
		endpointURL:           parsed,
		region:                region,
		bucket:                bucket,
		accessKeyID:           ak,
		secretAccessKey:       sk,
		publicBaseURL:         publicBase,
		applyPublicReadPolicy: cfg.ApplyPublicReadPolicy,
		httpClient:            httpClient,
		now:                   func() time.Time { return time.Now().UTC() },
	}, nil
}

// PublicURL resolves a relative object key onto the configured CDN/public bucket URL.
func (c *Client) PublicURL(objectKey string) string {
	cleaned := strings.TrimLeft(strings.TrimSpace(objectKey), "/")
	if cleaned == "" {
		return ""
	}
	return c.publicBaseURL + "/" + cleaned
}

// EnsureBucket verifies the target bucket exists, creating it and public-read policy in local dev if missing.
func (c *Client) EnsureBucket(ctx context.Context) error {
	c.ensureMu.Lock()
	defer c.ensureMu.Unlock()

	if c.bucketReady {
		return nil
	}

	status, err := c.doSignedRequest(ctx, http.MethodHead, c.bucketPath(), "", nil, "")
	if err != nil {
		return fmt.Errorf("check bucket %q: %w", c.bucket, err)
	}

	if status == http.StatusNotFound {
		createStatus, createErr := c.doSignedRequest(ctx, http.MethodPut, c.bucketPath(), "", nil, "")
		if createErr != nil {
			return fmt.Errorf("create bucket %q: %w", c.bucket, createErr)
		}
		if createStatus != http.StatusOK && createStatus != http.StatusCreated && createStatus != http.StatusConflict {
			return fmt.Errorf("create bucket %q returned unexpected status %d", c.bucket, createStatus)
		}
	} else if status >= http.StatusBadRequest && status != http.StatusForbidden {
		return fmt.Errorf("head bucket %q returned unexpected status %d", c.bucket, status)
	}

	if c.applyPublicReadPolicy {
		if err := c.putPublicReadPolicy(ctx); err != nil {
			return fmt.Errorf("apply public read policy to bucket %q: %w", c.bucket, err)
		}
	}

	c.bucketReady = true
	return nil
}

// PresignPutObject generates an AWS SigV4 query-presigned PUT URL restricted to contentType.
func (c *Client) PresignPutObject(objectKey, contentType string, expires time.Duration) (PresignedPut, error) {
	cleanedKey := strings.TrimLeft(strings.TrimSpace(objectKey), "/")
	if cleanedKey == "" {
		return PresignedPut{}, errors.New("object key is required")
	}
	cleanedCT := strings.TrimSpace(contentType)
	if cleanedCT == "" {
		return PresignedPut{}, errors.New("content type is required")
	}

	secs := int64(expires.Seconds())
	if secs < 1 {
		secs = 60
	}

	now := c.now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	credentialScope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, c.region)

	canonicalURI := c.objectPath(cleanedKey)
	params := map[string]string{
		"X-Amz-Algorithm":     "AWS4-HMAC-SHA256",
		"X-Amz-Credential":    c.accessKeyID + "/" + credentialScope,
		"X-Amz-Date":          amzDate,
		"X-Amz-Expires":       strconv.FormatInt(secs, 10),
		"X-Amz-SignedHeaders": "content-type;host",
	}
	canonicalQuery := buildCanonicalQuery(params)
	canonicalHeaders := fmt.Sprintf("content-type:%s\nhost:%s\n", cleanedCT, c.endpointURL.Host)

	canonicalRequest := strings.Join([]string{
		http.MethodPut,
		canonicalURI,
		canonicalQuery,
		canonicalHeaders,
		"content-type;host",
		unsignedPayloadSHA256,
	}, "\n")

	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	signature := c.signString(dateStamp, stringToSign)
	targetURL := fmt.Sprintf(
		"%s://%s%s?%s&X-Amz-Signature=%s",
		c.endpointURL.Scheme,
		c.endpointURL.Host,
		canonicalURI,
		canonicalQuery,
		signature,
	)

	return PresignedPut{
		UploadURL:       targetURL,
		ObjectKey:       cleanedKey,
		PublicURL:       c.PublicURL(cleanedKey),
		Method:          http.MethodPut,
		RequiredHeaders: map[string]string{"Content-Type": cleanedCT},
		ExpiresAt:       now.Add(time.Duration(secs) * time.Second),
	}, nil
}

// HeadObject verifies object existence in the bucket and returns its content type and size.
func (c *Client) HeadObject(ctx context.Context, objectKey string) (ObjectMeta, error) {
	cleanedKey := strings.TrimLeft(strings.TrimSpace(objectKey), "/")
	if cleanedKey == "" {
		return ObjectMeta{}, errors.New("object key is required")
	}

	req, err := c.newSignedRequest(ctx, http.MethodHead, c.objectPath(cleanedKey), "", nil, "")
	if err != nil {
		return ObjectMeta{}, err
	}

	resp, err := c.httpClient.Do(req) // #nosec G704 -- URL host validated at Client construction
	if err != nil {
		return ObjectMeta{}, fmt.Errorf("head object %q: %w", cleanedKey, err)
	}
	defer func() {
		_, _ = io.Copy(io.Discard, resp.Body)
		_ = resp.Body.Close()
	}()

	if resp.StatusCode == http.StatusNotFound {
		return ObjectMeta{}, ErrNotFound
	}
	if resp.StatusCode >= http.StatusBadRequest {
		return ObjectMeta{}, fmt.Errorf("head object %q returned status %d", cleanedKey, resp.StatusCode)
	}

	return ObjectMeta{
		ContentType: strings.TrimSpace(resp.Header.Get("Content-Type")),
		SizeBytes:   resp.ContentLength,
	}, nil
}

func (c *Client) putPublicReadPolicy(ctx context.Context) error {
	policy := map[string]any{
		"Version": "2012-10-17",
		"Statement": []map[string]any{
			{
				"Effect":    "Allow",
				"Principal": map[string]any{"AWS": []string{"*"}},
				"Action":    []string{"s3:GetObject"},
				"Resource":  []string{fmt.Sprintf("arn:aws:s3:::%s/*", c.bucket)},
			},
		},
	}

	body, err := json.Marshal(policy)
	if err != nil {
		return fmt.Errorf("marshal bucket policy: %w", err)
	}

	status, err := c.doSignedRequest(ctx, http.MethodPut, c.bucketPath(), "policy=", body, "application/json")
	if err != nil {
		return err
	}
	if status < http.StatusOK || status >= http.StatusMultipleChoices {
		return fmt.Errorf("put bucket policy returned status %d", status)
	}
	return nil
}

func (c *Client) doSignedRequest(
	ctx context.Context,
	method, canonicalURI, canonicalQuery string,
	body []byte,
	contentType string,
) (int, error) {
	req, err := c.newSignedRequest(ctx, method, canonicalURI, canonicalQuery, body, contentType)
	if err != nil {
		return 0, err
	}

	resp, err := c.httpClient.Do(req) // #nosec G704 -- URL host validated at Client construction
	if err != nil {
		return 0, err
	}
	defer func() {
		_, _ = io.Copy(io.Discard, resp.Body)
		_ = resp.Body.Close()
	}()

	return resp.StatusCode, nil
}

func (c *Client) newSignedRequest(
	ctx context.Context,
	method, canonicalURI, canonicalQuery string,
	body []byte,
	contentType string,
) (*http.Request, error) {
	now := c.now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	credentialScope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, c.region)

	payloadHash := emptyPayloadSHA256
	if len(body) > 0 {
		payloadHash = sha256Hex(body)
	}

	targetURL := fmt.Sprintf("%s://%s%s", c.endpointURL.Scheme, c.endpointURL.Host, canonicalURI)
	if canonicalQuery != "" {
		targetURL += "?" + canonicalQuery
	}

	var bodyReader io.Reader
	if len(body) > 0 {
		bodyReader = bytes.NewReader(body)
	}

	req, err := http.NewRequestWithContext(ctx, method, targetURL, bodyReader)
	if err != nil {
		return nil, fmt.Errorf("build request %s %s: %w", method, targetURL, err)
	}

	req.Host = c.endpointURL.Host
	req.Header.Set("X-Amz-Date", amzDate)
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)

	headersToSign := map[string]string{
		"host":                 c.endpointURL.Host,
		"x-amz-content-sha256": payloadHash,
		"x-amz-date":           amzDate,
	}
	if strings.TrimSpace(contentType) != "" {
		req.Header.Set("Content-Type", contentType)
		headersToSign["content-type"] = strings.TrimSpace(contentType)
	}

	headerKeys := make([]string, 0, len(headersToSign))
	for k := range headersToSign {
		headerKeys = append(headerKeys, k)
	}
	sort.Strings(headerKeys)

	var canonicalHeaders strings.Builder
	for _, k := range headerKeys {
		canonicalHeaders.WriteString(k)
		canonicalHeaders.WriteByte(':')
		canonicalHeaders.WriteString(headersToSign[k])
		canonicalHeaders.WriteByte('\n')
	}
	signedHeaders := strings.Join(headerKeys, ";")

	canonicalRequest := strings.Join([]string{
		method,
		canonicalURI,
		canonicalQuery,
		canonicalHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")

	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	signature := c.signString(dateStamp, stringToSign)
	authHeader := fmt.Sprintf(
		"AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		c.accessKeyID,
		credentialScope,
		signedHeaders,
		signature,
	)
	req.Header.Set("Authorization", authHeader)

	return req, nil
}

func (c *Client) bucketPath() string {
	base := strings.TrimRight(c.endpointURL.Path, "/")
	return base + "/" + awsURIEscape(c.bucket)
}

func (c *Client) objectPath(objectKey string) string {
	segments := strings.Split(strings.TrimLeft(objectKey, "/"), "/")
	encoded := make([]string, 0, len(segments))
	for _, seg := range segments {
		encoded = append(encoded, awsURIEscape(seg))
	}
	return c.bucketPath() + "/" + strings.Join(encoded, "/")
}

func (c *Client) signString(dateStamp, stringToSign string) string {
	kDate := hmacSHA256([]byte("AWS4"+c.secretAccessKey), dateStamp)
	kRegion := hmacSHA256(kDate, c.region)
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	return hex.EncodeToString(hmacSHA256(kSigning, stringToSign))
}

func buildCanonicalQuery(params map[string]string) string {
	keys := make([]string, 0, len(params))
	for k := range params {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, awsURIEscape(k)+"="+awsURIEscape(params[k]))
	}
	return strings.Join(parts, "&")
}

func awsURIEscape(raw string) string {
	var out strings.Builder
	for i := range len(raw) {
		ch := raw[i]
		isAlphaNum := (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')
		isUnreserved := ch == '-' || ch == '_' || ch == '.' || ch == '~'
		if isAlphaNum || isUnreserved {
			out.WriteByte(ch)
			continue
		}
		fmt.Fprintf(&out, "%%%02X", ch)
	}
	return out.String()
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func hmacSHA256(key []byte, data string) []byte {
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write([]byte(data))
	return mac.Sum(nil)
}
