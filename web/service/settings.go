package main

import (
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/renameio/v2"
)

const settingsLimit = 4 << 20

var anyAddress = address{
	page:    "http://this-drone.invalid",
	mavlink: "ws://this-drone.invalid" + mavlinkPath,
	cameras: "http://this-drone.invalid/media/",
}

type Settings struct {
	path string
}

type settingsText struct {
	Text string `json:"text"`
}

func NewSettings(path string) *Settings {
	return &Settings{path: path}
}

func readdressed(text string, from, to address) string {
	return strings.NewReplacer(
		from.mavlink+`"`, to.mavlink+`"`,
		from.cameras, to.cameras,
		from.page+`"`, to.page+`"`,
	).Replace(text)
}

func (s *Settings) Get(w http.ResponseWriter, r *http.Request) error {
	saved := settingsText{}
	raw, err := os.ReadFile(s.path)
	if err == nil {
		err = json.Unmarshal(raw, &saved)
	}
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	saved.Text = readdressed(saved.Text, anyAddress, addressUsed(r))
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, saved)
	return nil
}

func (s *Settings) save(given settingsText) error {
	raw, err := json.Marshal(given)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0o750); err != nil {
		return err
	}
	return renameio.WriteFile(s.path, raw, 0o640)
}

func (s *Settings) Put(w http.ResponseWriter, r *http.Request) error {
	r.Body = http.MaxBytesReader(w, r.Body, settingsLimit)
	body := json.NewDecoder(r.Body)
	body.DisallowUnknownFields()
	var given settingsText
	if err := body.Decode(&given); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return refuse(http.StatusRequestEntityTooLarge, "the app's settings are limited to 4 MiB")
		}
		return refuse(http.StatusBadRequest, `settings are sent as {"text": "<ini>"}`)
	}
	given.Text = readdressed(given.Text, addressUsed(r), anyAddress)
	if err := s.save(given); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
