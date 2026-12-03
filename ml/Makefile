PY ?= ../.venv/bin/python

.PHONY: all prepare train clean

all: prepare train

prepare:
	$(PY) prepare.py

train:
	$(PY) train.py

clean:
	rm -rf ../data/processed
	rm -f ../web/public/model/*
