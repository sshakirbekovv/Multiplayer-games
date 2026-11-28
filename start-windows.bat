@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Pixel Arena
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js не найден. Установи LTS-версию с https://nodejs.org и запусти этот файл снова.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Устанавливаю зависимости, это нужно один раз...
  call npm install || goto :fail
)
echo Собираю клиент...
call npm run build || goto :fail
echo.
echo Открой в браузере адрес из строки ниже. Окно не закрывай, пока играешь.
call npm start
pause
exit /b 0
:fail
echo Что-то пошло не так, смотри сообщение выше.
pause
exit /b 1
