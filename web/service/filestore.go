package main

import (
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"strconv"
	"strings"
	"syscall"
)

const (
	fileStoreLimit    = 1 << 30
	fileStoreHeadroom = 512 << 20
)

type FileStore struct {
	dir  string
	free func(dir string) (uint64, error)
}

type storedFile struct {
	Name     string `json:"name"`
	Size     int64  `json:"size"`
	Dir      bool   `json:"dir"`
	Modified int64  `json:"modified"`
}

func NewFileStore(dir string) *FileStore {
	return &FileStore{dir: dir, free: diskFree}
}

func (s *FileStore) root() (*os.Root, error) {
	if err := os.MkdirAll(s.dir, 0o750); err != nil {
		return nil, err
	}
	return os.OpenRoot(s.dir)
}

func storedName(r *http.Request) (string, error) {
	name := path.Clean("/" + r.PathValue("path"))[1:]
	if name == "" {
		return ".", nil
	}
	if strings.HasPrefix(name, ".") || strings.Contains(name, "/.") {
		return "", refuse(http.StatusBadRequest, "file names cannot start with a dot")
	}
	return name, nil
}

func (s *FileStore) Get(w http.ResponseWriter, r *http.Request) error {
	name, err := storedName(r)
	if err != nil {
		return err
	}
	root, err := s.root()
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	f, err := root.Open(name)
	if errors.Is(err, fs.ErrNotExist) {
		return refuse(http.StatusNotFound, "no such file")
	}
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	info, err := f.Stat()
	if err != nil {
		return err
	}
	if !info.IsDir() {
		http.ServeContent(w, r, info.Name(), info.ModTime(), f)
		return nil
	}
	entries, err := f.ReadDir(-1)
	if err != nil {
		return err
	}
	listed := make([]storedFile, 0, len(entries))
	for _, entry := range entries {
		info, err := entry.Info()
		if err != nil || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		listed = append(listed, storedFile{Name: entry.Name(), Size: info.Size(), Dir: entry.IsDir(), Modified: info.ModTime().UnixMilli()})
	}
	writeJSON(w, http.StatusOK, listed)
	return nil
}

func (s *FileStore) Put(w http.ResponseWriter, r *http.Request) error {
	name, err := s.writable(r)
	if err != nil {
		return err
	}
	root, err := s.root()
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	if err = root.MkdirAll(path.Dir(name), 0o750); err != nil {
		return err
	}
	part := path.Join(path.Dir(name), "."+path.Base(name)+".part")
	f, err := root.OpenFile(part, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o640)
	if err != nil {
		return err
	}
	_, err = io.Copy(f, http.MaxBytesReader(w, r.Body, fileStoreLimit))
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = root.Rename(part, name)
	}
	if err != nil {
		_ = root.Remove(part)
		return writeFailed(err)
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *FileStore) Write(w http.ResponseWriter, r *http.Request) error {
	name, err := s.writable(r)
	if err != nil {
		return err
	}
	offset, err := strconv.ParseInt(r.URL.Query().Get("offset"), 10, 64)
	if err != nil || offset < 0 {
		return refuse(http.StatusBadRequest, "offset must be a byte position")
	}
	root, err := s.root()
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	if err = root.MkdirAll(path.Dir(name), 0o750); err != nil {
		return err
	}
	f, err := root.OpenFile(name, os.O_WRONLY|os.O_CREATE, 0o640)
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	info, err := f.Stat()
	if err != nil {
		return err
	}
	if offset > info.Size() {
		return refuse(http.StatusConflict, "offset is past the end of the file")
	}
	if _, err := io.Copy(io.NewOffsetWriter(f, offset), http.MaxBytesReader(w, r.Body, fileStoreLimit)); err != nil {
		return writeFailed(err)
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *FileStore) Delete(w http.ResponseWriter, r *http.Request) error {
	name, err := storedName(r)
	if err != nil {
		return err
	}
	if name == "." {
		return refuse(http.StatusBadRequest, "name a file or folder to delete")
	}
	root, err := s.root()
	if err != nil {
		return err
	}
	defer func() { _ = root.Close() }()
	if err := root.RemoveAll(name); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *FileStore) writable(r *http.Request) (string, error) {
	name, err := storedName(r)
	if err != nil {
		return "", err
	}
	if name == "." {
		return "", refuse(http.StatusBadRequest, "name the file to write")
	}
	need := uint64(max(r.ContentLength, 0)) + fileStoreHeadroom
	if free, err := s.free(s.dir); err == nil && free < need {
		return "", refuse(http.StatusRequestEntityTooLarge, "not enough space left on this device")
	}
	return name, nil
}

func writeFailed(err error) error {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		return refuse(http.StatusRequestEntityTooLarge, "files on the device are limited to 1 GiB")
	}
	return err
}

func diskFree(dir string) (uint64, error) {
	var st syscall.Statfs_t
	if err := syscall.Statfs(dir, &st); err != nil {
		return 0, err
	}
	return st.Bavail * uint64(max(st.Bsize, 0)), nil
}
