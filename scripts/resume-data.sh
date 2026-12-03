#!/bin/bash
# Resume the MovieLens 25M download from existing part files.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$root/data"
cd "$root/data" || exit 1

total=261978986
parts=8
seg=$(( (total + parts - 1) / parts ))
url=https://files.grouplens.org/datasets/movielens/ml-25m.zip

filesize() {
  wc -c < "$1" 2>/dev/null | tr -d ' '
}

expected_size() {
  local i=$1
  local start=$((i * seg))
  local end=$((start + seg - 1))
  if [ "$end" -ge "$total" ]; then end=$((total - 1)); fi
  echo $((end - start + 1))
}

fetch_part() {
  local i=$1
  local want start end have attempt=1
  want=$(expected_size "$i")
  start=$((i * seg))
  end=$((start + seg - 1))
  [ "$end" -ge "$total" ] && end=$((total - 1))

  touch "part${i}"
  while :; do
    have=$(filesize "part${i}")
    have=${have:-0}
    if [ "$have" -ge "$want" ]; then
      if [ "$have" -gt "$want" ]; then
        # trim any overrun
        head -c "$want" "part${i}" > "part${i}.trim" && mv "part${i}.trim" "part${i}"
      fi
      printf 'part %s complete (%s bytes)\n' "$i" "$want" > "status${i}"
      return 0
    fi

    local from=$((start + have))
    local expect=$((end - from + 1))
    echo "part ${i}: attempt ${attempt}, have ${have}/${want}, range ${from}-${end}"
    rm -f "chunk${i}"
    curl -L --fail --silent --show-error \
      --connect-timeout 20 --speed-limit 2048 --speed-time 60 \
      --range "${from}-${end}" --output "chunk${i}" "$url" || true
    local got
    got=$(filesize "chunk${i}")
    got=${got:-0}
    if [ "$got" -eq "$expect" ]; then
      cat "chunk${i}" >> "part${i}"
    elif [ "$got" -gt 0 ] && [ "$got" -lt "$expect" ]; then
      cat "chunk${i}" >> "part${i}"
    fi
    rm -f "chunk${i}"
    attempt=$((attempt + 1))
    if [ "$attempt" -gt 40 ]; then
      printf 'part %s failed after %s attempts\n' "$i" "$attempt" > "status${i}"
      return 1
    fi
    sleep 2
  done
}

pids=()
for i in $(seq 0 $((parts - 1))); do
  fetch_part "$i" &
  pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid" || true; done

ok=1
for i in $(seq 0 $((parts - 1))); do
  have=$(filesize "part${i}")
  have=${have:-0}
  want=$(expected_size "$i")
  if [ "$have" != "$want" ]; then
    echo "part ${i} incomplete: ${have}/${want}"
    ok=0
  fi
done
[ "$ok" = "1" ] || { echo "DOWNLOAD INCOMPLETE"; exit 1; }

cat part{0,1,2,3,4,5,6,7} > ml-25m.zip
size=$(filesize ml-25m.zip)
echo "assembled ${size} bytes (expected ${total})"
[ "$size" = "$total" ] || { echo "SIZE MISMATCH"; exit 1; }

unzip -t ml-25m.zip > /dev/null || { echo "ZIP INVALID"; exit 1; }
echo "ZIP VALID"
unzip -q -o ml-25m.zip
echo "DATASET READY"
du -sh ml-25m
