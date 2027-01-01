@echo off
cd /d "%~dp0"
set PYTHONUTF8=1
where uv >nul 2>nul || (echo Please install uv first: https://docs.astral.sh/uv/ & pause & exit /b 1)
if not exist .venv uv venv --python 3.12 .venv || goto bad
uv pip install --python .venv --extra-index-url https://download.pytorch.org/whl/cu128 --index-strategy unsafe-best-match -r requirements.txt || goto bad
".venv\Scripts\python.exe" -c "from faster_whisper import download_model; download_model('large-v3')" || goto bad
".venv\Scripts\python.exe" -c "from demucs.pretrained import get_model; get_model('htdemucs')" || goto bad
echo.
echo Ready. Start it with start.cmd
pause
exit /b 0
:bad
echo Something went wrong. Read the lines above, then run setup.cmd again.
pause
exit /b 1
