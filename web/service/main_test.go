package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestInFightModeNothingIsKeptOnTheCard(t *testing.T) {
	flag := filepath.Join(t.TempDir(), "aircast-fight-mode")
	if got := stateDir(flag, "/run/x", "/var/lib/x"); got != "/var/lib/x" {
		t.Errorf("state in %q, want the saved folder", got)
	}
	if err := os.WriteFile(flag, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if got := stateDir(flag, "/run/x", "/var/lib/x"); got != "/run/x/state" {
		t.Errorf("state in %q in fight mode, want memory", got)
	}
}

func TestSettingsKeptByAircastdAreTakenOverWhole(t *testing.T) {
	ini := "[General]\nname=\"Дрон\"\\x\n"
	var out strings.Builder
	if err := importSettings(strings.NewReader(ini), &out); err != nil {
		t.Fatal(err)
	}
	var got settingsText
	if err := json.Unmarshal([]byte(out.String()), &got); err != nil || got.Text != ini {
		t.Errorf("imported %q, %v; want %q", got.Text, err, ini)
	}
}

func TestTheManifestTakesTheGroundStationsPlace(t *testing.T) {
	raw, err := os.ReadFile("../debian/aircast-groundstation.json")
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Provides []string `json:"provides"`
	}
	if err := json.Unmarshal(raw, &manifest); err != nil || len(manifest.Provides) != 1 || manifest.Provides[0] != "ground-station" {
		t.Errorf("provides %q, %v", manifest.Provides, err)
	}
}
