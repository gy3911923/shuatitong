#!/usr/bin/env bash
# 刷题通 · 无 Gradle 构建链（Windows Git Bash + JDK 17 + Android SDK Build-Tools 34）
# 环境变量：
#   ANDROID_BUILD_HOME  工具链目录（JDK / SDK / work / keystore，默认 <repo>/.toolchain）
#   ANDROID_HOME        Android SDK 目录（默认 <ANDROID_BUILD_HOME>/sdk）
#   JAVA_HOME           JDK 17 目录（默认 <ANDROID_BUILD_HOME>/jdk-17.0.12+7）
#   NODE_BIN / PYTHON_BIN  校验前端语法与合并 APK 用的解释器
#   KEYSTORE_PATH / KEYSTORE_PASS / KEYSTORE_ALIAS  签名密钥（密码可写在 <ANDROID_BUILD_HOME>/keystore.pass）
#   UPDATE_REPO         可选，覆写 update_config 的 owner/repo（默认读取 app/update_config.js）
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$DIR" && (pwd -W 2>/dev/null || pwd))"
AND="${ANDROID_BUILD_HOME:-$ROOT/.toolchain}"
JAVA_HOME="${JAVA_HOME:-$AND/jdk-17.0.12+7}"
export JAVA_HOME
export ANDROID_HOME="${ANDROID_HOME:-$AND/sdk}"
SDK="$ANDROID_HOME"
BT="$SDK/build-tools/34.0.0"
JAR="$SDK/platforms/android-34/android.jar"
WORK="$AND/work"
PROJ="$ROOT/android"
NODE="${NODE_BIN:-node}"
PY="${PYTHON_BIN:-python}"
KS="${KEYSTORE_PATH:-$AND/release.keystore}"
KEY_ALIAS="${KEYSTORE_ALIAS:-shuatitong}"
if [ -z "${KEYSTORE_PASS:-}" ] && [ -f "$AND/keystore.pass" ]; then
  KEYSTORE_PASS="$(tr -d '\r\n' < "$AND/keystore.pass")"
fi
KEYSTORE_PASS="${KEYSTORE_PASS:-}"

VER="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$PROJ/AndroidManifest.xml" | head -1)"
APK_NAME="刷题通_v${VER%.0}.apk"

rm -rf "$WORK"
mkdir -p "$WORK/flat" "$WORK/gen" "$WORK/classes" "$WORK/dex" "$PROJ/assets"

"$JAVA_HOME/bin/java" -version 2>&1 | head -1

# 1. 生成最新单文件前端（含 Android Bridge）
"$PY" -X utf8 -c "
import re,os
root='$ROOT/'
h=open(root+'app/index.html',encoding='utf-8').read()
css=open(root+'app/mobile.css',encoding='utf-8').read()
bank=open(root+'app/bank_data.js',encoding='utf-8').read()
plat=open(root+'app/platform.js',encoding='utf-8').read()
core=open(root+'app/core.js',encoding='utf-8').read()
quiz=open(root+'app/quiz.js',encoding='utf-8').read()
misc=open(root+'app/misc.js',encoding='utf-8').read()
upd=open(root+'app/update.js',encoding='utf-8').read()
cfg=open(root+'app/update_config.js',encoding='utf-8').read()
repo=os.environ.get('UPDATE_REPO','').strip()
if repo:
    cfg=\"window.__UPDATE_CONFIG__ = {api: 'https://api.github.com/repos/\"+repo+\"/releases/latest', autoCheck: true};\"
cfg=cfg.rstrip()+'\\nwindow.__UPDATE_EXTERNAL__ = true;'
out=h.replace('<link rel=\"manifest\" href=\"manifest.json\">','')
out=out.replace('<link rel=\"stylesheet\" href=\"mobile.css\">','<style>'+css+'</style>')
out=out.replace('<script src=\"bank_data.js\"></script>','<script>'+bank+'</script>')
out=out.replace('<script src=\"update_config.js\"></script>','<script>'+cfg+'</script>')
out=out.replace('<script src=\"core.js\"></script>','').replace('<script src=\"quiz.js\"></script>','').replace('<script src=\"misc.js\"></script>','').replace('<script src=\"update.js\"></script>','<script>'+core+'\n'+quiz+'\n'+misc+'\n'+upd+'</script>')
open(root+'刷题通_离线版.html','w',encoding='utf-8').write(out)
open('$PROJ/assets/index.html','w',encoding='utf-8').write(out)
scripts=re.findall(r'<script>(.*?)</script>',out,re.S)
open('$WORK/check.js','w',encoding='utf-8').write(scripts[-1])
print('assets size:',os.path.getsize('$PROJ/assets/index.html'))
"
"$NODE" --check "$WORK/check.js"
echo "[1/7] 前端资源打包与语法校验 OK"

# 2. 编译资源
"$BT/aapt2.exe" compile --dir "$PROJ/res" -o "$WORK/flat"
echo "[2/7] aapt2 compile OK"

# 3. 链接资源与清单
"$BT/aapt2.exe" link -o "$WORK/base.apk" -I "$JAR" \
  --manifest "$PROJ/AndroidManifest.xml" \
  -R "$WORK/flat"/*.flat \
  --java "$WORK/gen" --auto-add-overlay \
  --min-sdk-version 24 --target-sdk-version 34
echo "[3/7] aapt2 link OK"

# 4. 编译 Java
"$JAVA_HOME/bin/javac.exe" -source 8 -target 8 -encoding UTF-8 -cp "$JAR" \
  -d "$WORK/classes" \
  "$WORK/gen/com/huainan/shuatitong/R.java" \
  "$PROJ/src/com/huainan/shuatitong/MainActivity.java" \
  "$PROJ/src/com/huainan/shuatitong/ApkFileProvider.java"
echo "[4/7] javac OK"

# 5. DEX
"$JAVA_HOME/bin/java.exe" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
  --min-api 24 --lib "$JAR" --output "$WORK/dex" $(find "$WORK/classes" -name '*.class')
echo "[5/7] d8 OK"

# 6. 合并 APK 条目
"$PY" -X utf8 -c "
import zipfile
work='$WORK'; proj='$PROJ'
with zipfile.ZipFile(work+'/base.apk','r') as zin, zipfile.ZipFile(work+'/merged.apk','w') as zout:
    for it in zin.infolist():
        zi=zipfile.ZipInfo(it.filename,date_time=it.date_time)
        zi.compress_type=it.compress_type
        zout.writestr(zi,zin.read(it.filename))
    zout.write(work+'/dex/classes.dex','classes.dex',compress_type=zipfile.ZIP_DEFLATED)
    zout.write(proj+'/assets/index.html','assets/index.html',compress_type=zipfile.ZIP_DEFLATED)
print('merged ok')
"
echo "[6/7] APK 合并 OK"

# 7. 对齐 + 签名
if [ ! -f "$KS" ] || [ -z "$KEYSTORE_PASS" ]; then
  echo "缺少签名密钥或密码：请设置 KEYSTORE_PATH / KEYSTORE_PASS，或把密码写入 <ANDROID_BUILD_HOME>/keystore.pass" >&2
  exit 1
fi
"$BT/zipalign.exe" -f -p 4 "$WORK/merged.apk" "$WORK/aligned.apk"
"$JAVA_HOME/bin/java.exe" -jar "$BT/lib/apksigner.jar" sign --ks "$KS" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEYSTORE_PASS" --key-pass "pass:$KEYSTORE_PASS" \
  --out "$ROOT/$APK_NAME" "$WORK/aligned.apk"
"$JAVA_HOME/bin/java.exe" -jar "$BT/lib/apksigner.jar" verify --verbose "$ROOT/$APK_NAME" | head -14
echo "[7/7] 签名校验 OK -> $ROOT/$APK_NAME"
ls -lh "$ROOT/$APK_NAME"
