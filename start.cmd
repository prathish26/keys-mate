@echo off
title Keys Mate
cd /d "%~dp0"
set PYTHONUTF8=1
set HF_HUB_OFFLINE=1
".venv\Scripts\python.exe" -m engine.server
pause
