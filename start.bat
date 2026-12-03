@echo off
chcp 65001 >nul
title Nối Chữ
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [Lỗi] Chưa cài Node.js. Tải tại https://nodejs.org rồi chạy lại file này.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] Lần đầu chạy: đang cài đặt, vui lòng chờ một chút...
  call npm install
  if errorlevel 1 (
    echo [Lỗi] Cài đặt thất bại. Kiểm tra kết nối mạng rồi chạy lại.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Đã cài đặt sẵn, bỏ qua.
)

echo [2/2] Khởi động server và giao diện game...
start "Nối Chữ - Server + Web" /d "%~dp0" cmd /k npm run dev

timeout /t 8 /nobreak >nul
start "" http://localhost:5173

echo.
echo Game đang chạy tại http://localhost:5173
echo Thử 2 người trên cùng máy: mở thêm 1 tab nữa.
echo Muốn tắt game: đóng cửa sổ "Nối Chữ - Server + Web".
echo.
timeout /t 8 >nul
