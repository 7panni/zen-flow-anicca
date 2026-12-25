#!/bin/bash
set -eu
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
sdk="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export PATH="$JAVA_HOME/bin:$sdk/build-tools/35.0.0:$PATH"
jar="$sdk/platforms/android-35/android.jar"
mkdir -p ../work
b=$(mktemp -d "$PWD/../work/build-flow.XXXXXX")
mkdir "$b/assets" "$b/classes"
python3 assets.py "$b/assets"
aapt2 compile --dir res -o "$b/res.zip"
aapt2 link -I "$jar" --manifest AndroidManifest.xml -A "$b/assets" -o "$b/base.apk" "$b/res.zip"
javac --release 8 -classpath "$jar" -d "$b/classes" FlowActivity.java
d8 --min-api 26 --lib "$jar" --output "$b" "$b"/classes/com/qiye/sewuchang/flow/*.class
(cd "$b" && zip -q base.apk classes.dex)
zipalign -f 4 "$b/base.apk" "$b/aligned.apk"
apk=../work/色无常·染与流.apk
apksigner sign --ks "$HOME/.android/debug.keystore" --ks-key-alias androiddebugkey --ks-pass pass:android --out "$apk" "$b/aligned.apk"
apksigner verify --verbose "$apk"
aapt2 dump badging "$apk" | grep -E 'package:|sdkVersion|launchable-activity|uses-permission'
ls -lh "$apk"
