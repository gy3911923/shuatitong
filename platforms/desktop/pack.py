#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 Electron 运行时 + 桌面壳代码 + 内嵌前端打包为各平台免安装包（Windows / Linux / macOS 共用）。

用法：
    node build_assets.js
    python pack.py [--target win|linux|mac] [--arch x64|arm64]

产物写到 release/：ShuaTiTong_v<版本>_<tag>.zip 或 .tar.gz
    win-x64   → ShuaTiTong_v5.8.0_win.zip       解压双击 ShuaTiTong.exe
    linux-x64 → ShuaTiTong_v5.8.0_linux.tar.gz  解压执行 ./shuatitong
    mac-arm64 → ShuaTiTong_v5.8.0_mac-arm64.zip 解压得到 ShuaTiTong.app
    mac-x64   → ShuaTiTong_v5.8.0_mac-x64.zip

中间产物留在 platforms/desktop/build/<tag>/，便于冒烟测试；build/ 不入库。
依赖：node（生成 www/index.html）、已 npm install electron（dist 在 node_modules/electron/dist）。
macOS 目标必须在 macOS 上打包（保留符号链接、执行位、ad-hoc 签名、icns 图标）。"""
import argparse
import io
import json
import os
import platform as pyplatform
import plistlib
import re
import shutil
import struct
import subprocess
import sys
import tarfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
DIST = os.path.join(HERE, 'node_modules', 'electron', 'dist')
BUILD = os.path.join(HERE, 'build')
RELEASE = os.path.join(ROOT, 'release')
KEEP_LOCALES = {'en-US.pak', 'zh-CN.pak', 'zh-TW.pak', 'zh_CN.pak', 'zh_TW.pak'}
KEEP_LPROJ = {'en.lproj', 'zh_CN.lproj', 'zh_TW.lproj', 'Base.lproj'}
APP_FILES = ['package.json', 'main.js', 'preload.js', 'icon.png']
MAC_PLIST_EDITS = {
    'CFBundleExecutable': 'ShuaTiTong',
    'CFBundleName': '刷题通',
    'CFBundleDisplayName': '刷题通',
    'CFBundleIdentifier': 'com.shuatitong.desktop',
}
BUNDLE_ID_LEGACY = 'com.github.Electron'


def die(msg):
    print('ERROR: ' + msg, file=sys.stderr)
    sys.exit(1)


def read_version():
    p = os.path.join(RELEASE, 'VERSION')
    if not os.path.exists(p):
        die('缺少 release/VERSION')
    ver = io.open(p, encoding='utf-8').read().strip()
    if not re.match(r'^\d+\.\d+\.\d+$', ver):
        die('release/VERSION 格式应为 x.y.z：' + repr(ver))
    return ver


def detect_target():
    if sys.platform.startswith('win'):
        return 'win'
    if sys.platform == 'darwin':
        return 'mac'
    return 'linux'


def detect_arch():
    m = pyplatform.machine().lower()
    return 'arm64' if m in ('arm64', 'aarch64') else 'x64'


def write_app_dir(dest, ver):
    """把壳代码与内嵌前端写入 resources/app，并把 package.json 版本对齐 release/VERSION。"""
    os.makedirs(dest, exist_ok=True)
    for f in APP_FILES:
        src = os.path.join(HERE, f)
        if not os.path.isfile(src):
            die('缺少壳文件：' + f)
        if f == 'package.json':
            pkg = json.load(io.open(src, encoding='utf-8'))
            pkg['version'] = ver
            io.open(os.path.join(dest, f), 'w', encoding='utf-8', newline='\n').write(
                json.dumps(pkg, ensure_ascii=False, indent=2) + '\n')
        else:
            shutil.copy2(src, os.path.join(dest, f))
    www = os.path.join(HERE, 'www', 'index.html')
    if not os.path.isfile(www):
        die('缺少 www/index.html，请先运行 node build_assets.js')
    os.makedirs(os.path.join(dest, 'www'), exist_ok=True)
    shutil.copy2(www, os.path.join(dest, 'www', 'index.html'))
    html = io.open(www, encoding='utf-8').read()
    if re.search(r'sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_|xbmodel', html):
        die('前端产物中检测到疑似密钥或私有接口，已中止')


def fresh_stage(tag):
    stage = os.path.join(BUILD, tag)
    if os.path.isdir(stage):
        shutil.rmtree(stage)
    os.makedirs(stage)
    return stage


# ---------------------------------------------------------------- Windows
def stage_win(ver, arch, stage):
    if not os.path.isfile(os.path.join(DIST, 'electron.exe')):
        die('未找到 Windows Electron 运行时（node_modules/electron/dist/electron.exe）')
    out = os.path.join(stage, 'ShuaTiTong')
    shutil.copytree(DIST, out, symlinks=True,
                    ignore=shutil.ignore_patterns('default_app.asar'))
    os.replace(os.path.join(out, 'electron.exe'), os.path.join(out, 'ShuaTiTong.exe'))
    loc = os.path.join(out, 'locales')
    if os.path.isdir(loc):
        for f in os.listdir(loc):
            if f not in KEEP_LOCALES:
                os.remove(os.path.join(loc, f))
    for junk in ('resources/default_app.asar',):
        p = os.path.join(out, junk)
        if os.path.exists(p):
            os.remove(p)
    write_app_dir(os.path.join(out, 'resources', 'app'), ver)
    return out


# ---------------------------------------------------------------- Linux
def stage_linux(ver, arch, stage):
    if not os.path.isfile(os.path.join(DIST, 'electron')):
        die('未找到 Linux Electron 运行时（node_modules/electron/dist/electron）')
    out = os.path.join(stage, 'ShuaTiTong')
    shutil.copytree(DIST, out, symlinks=True,
                    ignore=shutil.ignore_patterns('default_app.asar'))
    binp = os.path.join(out, 'electron')
    newbin = os.path.join(out, 'ShuaTiTong')
    os.replace(binp, newbin)
    os.chmod(newbin, 0o755)
    loc = os.path.join(out, 'locales')
    if os.path.isdir(loc):
        for f in os.listdir(loc):
            if f not in KEEP_LOCALES:
                try:
                    os.remove(os.path.join(loc, f))
                except OSError:
                    pass
    write_app_dir(os.path.join(out, 'resources', 'app'), ver)
    # 启动脚本：容器内 chrome-sandbox 未设 setuid 时 Electron 会拒绝启动，统一加 --no-sandbox（仅本地界面，无远程内容）
    launcher = os.path.join(out, 'shuatitong')
    io.open(launcher, 'w', encoding='utf-8', newline='\n').write(
        '#!/bin/sh\n'
        'DIR="$(cd "$(dirname "$0")" && pwd)"\n'
        'exec "$DIR/ShuaTiTong" --no-sandbox "$@"\n')
    os.chmod(launcher, 0o755)
    io.open(os.path.join(stage, '使用说明.txt'), 'w', encoding='utf-8', newline='\n').write(
        '刷题通 Linux 版（免安装）\n\n'
        '1. 解压：tar -xzf ShuaTiTong_v%s_linux.tar.gz\n'
        '2. 运行：./ShuaTiTong/shuatitong\n'
        '   或为该脚本创建桌面快捷方式（指向 shuatitong 的绝对路径）。\n\n'
        '说明：程序仅加载本地页面，启动脚本带 --no-sandbox 以适配未配置 setuid 沙箱的发行版；\n'
        '数据保存在本机用户目录（Electron userData），学习记录不上传。\n' % ver)
    return out


# ---------------------------------------------------------------- macOS
def macho_arch(path):
    """返回 Mach-O 可执行文件的架构（x64/arm64/fat/未知）。"""
    try:
        with open(path, 'rb') as f:
            head = f.read(8)
        if len(head) < 8:
            return 'unknown'
        magic_le = struct.unpack('<I', head[:4])[0]
        if magic_le == 0xFEEDFACF:  # MH_MAGIC_64 (little-endian)
            cpu = struct.unpack('<I', head[4:8])[0] & 0xFFFFFFFF
            if cpu == 0x0100000C:
                return 'arm64'
            if cpu == 0x01000007:
                return 'x64'
            return 'cpu:%#x' % cpu
        if magic_le in (0xBEBAFECA, 0xBFBAFECA):
            return 'fat'
        return 'unknown'
    except OSError:
        return 'unknown'


def make_icns(app_res):
    """用 sips + iconutil 由 icon.png 生成 icon.icns；失败返回 False（不阻断打包）。"""
    src = os.path.join(HERE, 'icon.png')
    iconset = os.path.join(HERE, 'build', 'icon.iconset')
    if os.path.isdir(iconset):
        shutil.rmtree(iconset)
    os.makedirs(iconset)
    specs = [(16, 'icon_16x16.png'), (32, 'icon_16x16@2x.png'), (32, 'icon_32x32.png'),
             (64, 'icon_32x32@2x.png'), (128, 'icon_128x128.png'), (256, 'icon_128x128@2x.png'),
             (256, 'icon_256x256.png'), (512, 'icon_256x256@2x.png'), (512, 'icon_512x512.png'),
             (1024, 'icon_512x512@2x.png')]
    try:
        for px, name in specs:
            r = subprocess.run(['sips', '-z', str(px), str(px), src, '--out',
                                os.path.join(iconset, name)],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if r.returncode != 0:
                return False
        r = subprocess.run(['iconutil', '-c', 'icns', iconset, '-o', os.path.join(app_res, 'icon.icns')],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return r.returncode == 0
    except OSError:
        return False
    finally:
        shutil.rmtree(iconset, ignore_errors=True)


def stage_mac(ver, arch, stage):
    src_app = os.path.join(DIST, 'Electron.app')
    if not os.path.isdir(src_app):
        die('未找到 macOS Electron 运行时（node_modules/electron/dist/Electron.app）')
    if sys.platform != 'darwin':
        die('macOS 版必须在 macOS 上打包（需要 ditto / codesign 保留权限并签名）')
    out = os.path.join(stage, 'ShuaTiTong.app')
    shutil.copytree(src_app, out, symlinks=True)
    res = os.path.join(out, 'Contents', 'Resources')
    macos = os.path.join(out, 'Contents', 'MacOS')
    old_bin = os.path.join(macos, 'Electron')
    new_bin = os.path.join(macos, 'ShuaTiTong')
    if not os.path.isfile(old_bin):
        die('Electron.app 结构异常：缺少 Contents/MacOS/Electron')
    os.replace(old_bin, new_bin)

    got = macho_arch(new_bin)
    if got not in (arch, 'fat'):
        die('Electron 运行时架构为 %s，与目标 %s 不一致（检查 npm_config_arch 下载）' % (got, arch))

    for junk in ('default_app.asar',):
        p = os.path.join(res, junk)
        if os.path.exists(p):
            os.remove(p)
    # 语言包瘦身：只留 en / zh_CN / zh_TW 与 Base
    try:
        for name in os.listdir(res):
            if name.endswith('.lproj') and name not in KEEP_LPROJ:
                shutil.rmtree(os.path.join(res, name), ignore_errors=True)
    except OSError:
        pass

    plist_path = os.path.join(out, 'Contents', 'Info.plist')
    with open(plist_path, 'rb') as f:
        pl = plistlib.load(f)
    pl.update(MAC_PLIST_EDITS)
    pl['CFBundleShortVersionString'] = ver
    pl['CFBundleVersion'] = ver
    pl['LSMinimumSystemVersion'] = pl.get('LSMinimumSystemVersion') or '11.0'
    pl['NSHumanReadableCopyright'] = '刷题通 · MIT License'
    if make_icns(res):
        pl['CFBundleIconFile'] = 'icon.icns'
        legacy = os.path.join(res, 'electron.icns')
        if os.path.exists(legacy):
            os.remove(legacy)
    else:
        pl['CFBundleIconFile'] = pl.get('CFBundleIconFile') or 'electron.icns'
    with open(plist_path, 'wb') as f:
        plistlib.dump(pl, f)

    write_app_dir(os.path.join(res, 'app'), ver)

    # 改了 Info.plist 与可执行文件名，必须重新 ad-hoc 签名，否则 Apple Silicon 拒绝运行
    for cmd in (['xattr', '-cr', out],
                ['codesign', '--force', '--deep', '--sign', '-', out],
                ['codesign', '--verify', '--deep', '--strict', out]):
        r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if r.returncode != 0 and cmd[1] != '--verify':
            die(' '.join(cmd[:2]) + ' 失败：' + r.stdout.decode('utf-8', 'replace')[-300:])
    return out


# ---------------------------------------------------------------- 归档
def pack_zip(src, zip_path, arc_prefix):
    if os.path.exists(zip_path):
        os.remove(zip_path)
    n = 0
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for dp, _dn, fns in os.walk(src):
            for fn in fns:
                full = os.path.join(dp, fn)
                if not os.path.isfile(full):
                    continue
                rel = os.path.relpath(full, src).replace('\\', '/')
                z.write(full, arc_prefix + '/' + rel, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
                n += 1
    return n


def pack_mac(app, zip_path):
    """macOS 用 ditto 保留符号链接、执行位与签名；--keepParent 使解压得到 ShuaTiTong.app。"""
    if os.path.exists(zip_path):
        os.remove(zip_path)
    r = subprocess.run(['ditto', '-c', '-k', '--keepParent', app, zip_path],
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if r.returncode != 0:
        die('ditto 打包失败：' + r.stdout.decode('utf-8', 'replace')[-300:])
    return -1


def pack_tar(src, tar_path, arc_prefix):
    if os.path.exists(tar_path):
        os.remove(tar_path)
    with tarfile.open(tar_path, 'w:gz', compresslevel=6) as t:
        t.add(src, arcname=arc_prefix, recursive=True)
        extra = os.path.join(os.path.dirname(src), '使用说明.txt')
        if os.path.isfile(extra):
            t.add(extra, arcname=arc_prefix + '_使用说明.txt')
    return -1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--target', choices=['win', 'linux', 'mac'], default=detect_target())
    ap.add_argument('--arch', choices=['x64', 'arm64'], default=detect_arch())
    args = ap.parse_args()
    target, arch = args.target, args.arch
    ver = read_version()
    tag = '%s-%s' % (target, arch)
    stage = fresh_stage(tag)
    os.makedirs(RELEASE, exist_ok=True)

    if target == 'win':
        out_dir = stage_win(ver, arch, stage)
        out = os.path.join(RELEASE, 'ShuaTiTong_v%s_win.zip' % ver)
        n = pack_zip(out_dir, out, 'ShuaTiTong')
        staged = out_dir
    elif target == 'linux':
        out_dir = stage_linux(ver, arch, stage)
        out = os.path.join(RELEASE, 'ShuaTiTong_v%s_linux.tar.gz' % ver)
        n = pack_tar(out_dir, out, 'ShuaTiTong')
        staged = os.path.join(out_dir, 'shuatitong')
    else:
        out_dir = stage_mac(ver, arch, stage)
        out = os.path.join(RELEASE, 'ShuaTiTong_v%s_mac-%s.zip' % (ver, arch))
        n = pack_mac(out_dir, out)
        staged = os.path.join(out_dir, 'Contents', 'MacOS', 'ShuaTiTong')

    if not os.path.isfile(out):
        die('未生成产物：' + out)
    print('package: %s' % out)
    if n > 0:
        print('files: %d' % n)
    print('size_mb: %.1f' % (os.path.getsize(out) / 1048576.0))
    print('staged: %s' % staged)
    return 0


if __name__ == '__main__':
    sys.exit(main())
