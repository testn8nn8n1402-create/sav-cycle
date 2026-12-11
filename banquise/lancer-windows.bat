@echo off
rem LA BANQUISE : lance le serveur et la fenetre du jeu. Double-clique, puis lance ton LIVE dans TikTok LIVE Studio.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Installe Node.js 22 ou plus recent : https://nodejs.org & pause & exit /b 1)
if not exist node_modules (
  echo Installation, une seule fois...
  call npm install || (pause & exit /b 1)
)
if not exist pseudo.txt set /p PSEUDO=Ton pseudo TikTok, sans @ : 
if not exist pseudo.txt >pseudo.txt echo %PSEUDO%
set /p PSEUDO=<pseudo.txt
start "LA BANQUISE - serveur (ne pas fermer)" cmd /k npm start -- --user %PSEUDO%
timeout /t 3 >nul
start "" chrome --user-data-dir="%LOCALAPPDATA%\banquise-chrome" --app=http://localhost:8787/?auto --window-size=608,1080 --autoplay-policy=no-user-gesture-required
