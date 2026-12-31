package main

import (
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/google/renameio/v2"
)

const settingsLimit = 4 << 20

var anyAddress = address{
	page:    "http://this-drone.invalid",
	mavlink: "ws://this-drone.invalid" + mavlinkPath,
	cameras: "http://this-drone.invalid/media/",
}

type Settings struct {
	saving sync.Mutex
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

func (t settingsText) tag() string {
	return fmt.Sprintf(`"%x"`, sha256.Sum256([]byte(t.Text)))
}

func (s *Settings) saved() (settingsText, error) {
	saved := settingsText{}
	raw, err := os.ReadFile(s.path)
	if errors.Is(err, fs.ErrNotExist) {
		return saved, nil
	}
	if err != nil {
		return saved, err
	}
	return saved, json.Unmarshal(raw, &saved)
}

func (s *Settings) Get(w http.ResponseWriter, r *http.Request) error {
	saved, err := s.saved()
	if err != nil {
		return err
	}
	w.Header().Set("ETag", saved.tag())
	saved.Text = readdressed(saved.Text, anyAddress, addressUsed(r))
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, saved)
	return nil
}

func (s *Settings) save(given settingsText, over string) error {
	s.saving.Lock()
	defer s.saving.Unlock()
	if over != "" {
		saved, err := s.saved()
		if err != nil {
			return err
		}
		if saved.tag() != over {
			return refuse(http.StatusPreconditionFailed, "someone else saved the settings since they were read")
		}
	}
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
	if err := s.save(given, strings.TrimPrefix(r.Header.Get("If-Match"), "W/")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
