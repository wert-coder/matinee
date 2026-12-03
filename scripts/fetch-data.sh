#!/bin/bash
# Download MovieLens 25M from scratch, then assemble and unzip it.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root" || exit 1
mkdir -p data
rm -f data/part{0,1,2,3,4,5,6,7} data/ml-25m.zip data/chunk{0,1,2,3,4,5,6,7}
exec "$root/scripts/resume-data.sh"
