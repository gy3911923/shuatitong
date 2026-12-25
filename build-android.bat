@echo off
chcp 65001 >nul
echo ============================================
echo  刷题通 Android APK 构建
echo  需环境变量：ANDROID_BUILD_HOME / KEYSTORE_PASS（或 keystore.pass）
echo  需 Git Bash、JDK 17、Android SDK Build-Tools 34
echo ============================================
bash "%~dp0android\pack_apk.sh"
pause
