package main

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestExportMatchesPublishedContract(t *testing.T) {
	path := filepath.Join(t.TempDir(), "generated", "spec.json")
	if err := export(path); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	want, err := os.ReadFile("../../../contracts/openapi.json")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Fatal("contract out of date, run make gen")
	}
	for _, invalid := range []string{filepath.Dir(path), filepath.Join(path, "spec.json")} {
		if export(invalid) == nil {
			t.Errorf("wrote to invalid path %s", invalid)
		}
	}
}
