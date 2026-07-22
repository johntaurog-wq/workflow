#!/usr/bin/env bash
#
# Ferma backend (:8080) e frontend (:4300) del progetto workflow.
#
kill "$(cat /tmp/wf_backend.pid 2>/dev/null)" 2>/dev/null || true

for port in 8080 4300; do
  pids="$(lsof -ti tcp:$port 2>/dev/null || true)"
  [ -n "$pids" ] && kill $pids 2>/dev/null || true
done
sleep 1
# eventuale forzatura
for port in 8080 4300; do
  pids="$(lsof -ti tcp:$port 2>/dev/null || true)"
  [ -n "$pids" ] && kill -9 $pids 2>/dev/null || true
done

echo "Fermati backend (:8080) e frontend (:4300)."
