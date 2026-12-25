#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 Electron 运行时 + 本目录壳代码 + 内嵌前端打包为 Windows 免安装 zip。
依赖：先执行 `node build_assets.js` 生成 www/index.html，且本机已 `npm install` Electron。
产物：release/ShuaTiTong_v<版本>_win.zip（解压后双击 ShuaTiTong.exe）。"""
import os
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
DIST = os.path.join(HERE, 'node_modules', 'electron', 'dist')
KEEP_LOCALES = {'zh-CN.pak', 'en-US.pak'}
SKIP_TOP = {'electron.exe'}            # 单独改名为 ShuaTiTong.exe 写入
SKIP_DIST_FILES = {'resources/default_app.asar'}


def main():
    ver_file = os.path.join(ROOT, 'release', 'VERSION')
    if not os.path.exists(ver_file):
        print('ERROR: 缺少 release/VERSION', file=sys.stderr)
        return 1
    ver = open(ver_file, encoding='utf-8').read().strip()
    if not os.path.isdir(DIST):
        print('ERROR: 未安装 Electron（platforms/desktop/node_modules/electron/dist 不存在）', file=sys.stderr)
        return 1
    www = os.path.join(HERE, 'www', 'index.html')
    if not os.path.exists(www):
        print('ERROR: 缺少 www/index.html，请先运行 node build_assets.js', file=sys.stderr)
        return 1

    out_dir = os.path.join(ROOT, 'release')
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, 'ShuaTiTong_v%s_win.zip' % ver)
    if os.path.exists(out):
        os.remove(out)

    def add(z, src, arc):
        if not os.path.isfile(src):
            return
        z.write(src, arc, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)

    count = 0
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for name in os.listdir(DIST):
            p = os.path.join(DIST, name)
            rel_top = name.replace('\\', '/')
            if rel_top in SKIP_TOP:
                add(z, p, 'ShuaTiTong/ShuaTiTong.exe')
                count += 1
                continue
            if os.path.isdir(p):
                for dp, _dn, fn in os.walk(p):
                    rel = os.path.relpath(dp, DIST).replace('\\', '/')
                    if rel == 'locales':
                        for f in fn:
                            if f in KEEP_LOCALES:
                                add(z, os.path.join(dp, f), 'ShuaTiTong/locales/' + f)
                                count += 1
                        continue
                    for f in fn:
                        arc = 'ShuaTiTong/' + rel + '/' + f
                        if arc.replace('ShuaTiTong/', '') in SKIP_DIST_FILES:
                            continue
                        add(z, os.path.join(dp, f), arc)
                        count += 1
            else:
                if rel_top in SKIP_DIST_FILES:
                    continue
                add(z, p, 'ShuaTiTong/' + rel_top)
                count += 1
        for f in ['package.json', 'main.js', 'preload.js', 'icon.png']:
            add(z, os.path.join(HERE, f), 'ShuaTiTong/resources/app/' + f)
            count += 1
        add(z, www, 'ShuaTiTong/resources/app/www/index.html')
        count += 1

    size_mb = os.path.getsize(out) / 1048576
    print('zip:', out)
    print('files:', count, 'size_mb: %.1f' % size_mb)
    return 0


if __name__ == '__main__':
    sys.exit(main())
