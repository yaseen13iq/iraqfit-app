#!/usr/bin/env bash
# يشتغل داخل المحاكي: يثبت التطبيق، يشغّل الاختبارات، ويقيس حجم التطبيق
set -x
PKG=com.iraqfit.app
OUT=$PWD/e2e-out; mkdir -p "$OUT/shots"
adb root >/dev/null 2>&1; sleep 3
adb install -r app-release.apk
size() { adb shell "du -sk /data/data/$PKG /data/user_de/0/$PKG 2>/dev/null; du -sk /sdcard/Android/data/$PKG 2>/dev/null" | awk -v t="$1" '{s+=$1} END {print t": "s" KB"}' >> "$OUT/size.txt"; adb shell "du -ak /data/data/$PKG 2>/dev/null | sort -n | tail -25" >> "$OUT/size.txt"; }
size installed
adb shell cmd uimode night no
cd e2e
maestro test -e CODE="$CODE" --test-output-dir "$OUT/m1" flows/01_welcome_login.yaml; echo "flow1=$?" >> "$OUT/result.txt"
size after_login
maestro test -e MODE=light --test-output-dir "$OUT/m2" flows/02_member_tour.yaml; echo "flow2=$?" >> "$OUT/result.txt"
adb shell cmd uimode night yes; sleep 2
maestro test -e MODE=dark --test-output-dir "$OUT/m3" flows/02_member_tour.yaml; echo "flow3=$?" >> "$OUT/result.txt"
size after_tour
cp -r shots/* "$OUT/shots/" 2>/dev/null
adb logcat -d -t 3000 | grep -iE "ReactNativeJS|AndroidRuntime|FATAL" | tail -200 > "$OUT/logcat.txt"
exit 0
