#!/usr/bin/env bash
# يشتغل على جهاز ماك: يشغّل محاكي آيفون، يثبت التطبيق، يشغّل الاختبارات بالوضعين، ويحفظ الصور
set -x
APP="$1"; UDID="$2"
OUT=$PWD/e2e-out; mkdir -p "$OUT/shots"
xcrun simctl install "$UDID" "$APP"
xcrun simctl ui "$UDID" appearance light
# نسمح بالإشعارات مسبقاً حتى ما تطلع نافذة السماح
xcrun simctl privacy "$UDID" grant all com.iraqfit.app 2>/dev/null || true
cd e2e
maestro --device "$UDID" test -e CODE="$CODE" --test-output-dir "$OUT/m1" flows/01_welcome_login.yaml; echo "flow1=$?" >> "$OUT/result.txt"
maestro --device "$UDID" test -e MODE=light --test-output-dir "$OUT/m2" flows/02_member_tour.yaml; echo "flow2=$?" >> "$OUT/result.txt"
xcrun simctl ui "$UDID" appearance dark; sleep 2
maestro --device "$UDID" test -e MODE=dark --test-output-dir "$OUT/m3" flows/02_member_tour.yaml; echo "flow3=$?" >> "$OUT/result.txt"
cp -r shots/* "$OUT/shots/" 2>/dev/null
xcrun simctl spawn "$UDID" log show --last 20m --predicate 'process == "araqfyt"' --style compact 2>/dev/null | grep -v xctest | grep -iE "error|exception|fatal|warn|ReactNativeJS|javascript" | tail -300 > "$OUT/ios-log.txt"
DATA=$(xcrun simctl get_app_container "$UDID" com.iraqfit.app data 2>/dev/null); [ -n "$DATA" ] && du -sk "$DATA" > "$OUT/size.txt"
exit 0
