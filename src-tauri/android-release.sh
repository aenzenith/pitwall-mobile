#!/bin/sh
# A release APK to install by hand, for arm64 phones. The page must be bundled into ../dist first
# (`npx vite build` in the project); this builds the library for release, packs it with Gradle,
# aligns it and signs it with Pitwall's own release key, then puts it into ~/Downloads.
#
# The key: ~/.pitwall-android/pitwall-release.jks (alias `pitwall`), its password in the login
# Keychain as the generic password "Pitwall Android release key". Every later APK must be signed
# with this same key, or the phone refuses it as an update: keep a backup of both.
set -eu
cd "$(dirname "$0")"
[ -f ../dist/index.html ] || { echo "No ../dist: run npx vite build in the project first." >&2; exit 1; }
# One older than its sources is another version's page: 1.7.2 went out with 1.7.1's dock that way.
if [ -n "$(find ../src ../public ../index.html ../package.json ../vite.config.ts -newer ../dist/index.html -type f 2>/dev/null | head -1)" ]; then
  echo "../dist is older than the page's sources: run npx vite build in the project first." >&2; exit 1
fi
# A page built with a test manifest (`VITE_PW_UPDATE_TEST`, src/lib/update.ts) asks GitHub nothing:
# only a test build, one numbered by PW_VERSION, may carry it.
if [ -z "${PW_VERSION:-}" ] && grep -rqsE 'apk\\?"[[:space:]]*:[[:space:]]*\\?"Pitwall-' ../dist/assets; then
  echo "../dist carries a test manifest (VITE_PW_UPDATE_TEST): run npx vite build again without it." >&2; exit 1
fi

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export NDK_HOME="${NDK_HOME:-$ANDROID_HOME/ndk/27.2.12479018}"
export JAVA_HOME="${JAVA_HOME:-/Library/Java/JavaVirtualMachines/jdk-17.jdk/Contents/Home}"
export ANDROID_USER_HOME="${ANDROID_USER_HOME:-$HOME/Library/Android/user-home}"
mkdir -p "$ANDROID_USER_HOME"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/target}"
export TAURI_ANDROID_PROJECT_PATH="$PWD/gen/android"
export WRY_ANDROID_PACKAGE=com.aenzenith.pitwall WRY_ANDROID_LIBRARY=pitwall_mobile_lib
export TAURI_ANDROID_PACKAGE_UNESCAPED="$WRY_ANDROID_PACKAGE"
export WRY_ANDROID_KOTLIN_FILES_OUT_DIR="$TAURI_ANDROID_PROJECT_PATH/app/src/main/java/com/aenzenith/pitwall/generated"
bin="$NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"
export CC_aarch64_linux_android="$bin/aarch64-linux-android28-clang"
export AR_aarch64_linux_android="$bin/llvm-ar"
export CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER="$CC_aarch64_linux_android"
export CARGO_TARGET_AARCH64_LINUX_ANDROID_RUSTFLAGS="-C link-arg=-Wl,-z,max-page-size=16384"
mkdir -p "$WRY_ANDROID_KOTLIN_FILES_OUT_DIR"
# The page is embedded as the crate compiles: its own crate is built again, so a ../dist newer
# than the last build is never left out (the dependencies stay built).
cargo clean --release --target aarch64-linux-android -p pitwall-mobile
# `custom-protocol`: the page is served from inside the app, never from the dev server's address.
cargo build --locked --release --lib --target aarch64-linux-android --features "${PW_FEATURES:-custom-protocol}"

cd gen/android
# Android's own version (Settings › Apps, and what an update is compared by) is tauri.conf.json's,
# numbered as Tauri's CLI numbers it: Gradle reads app/tauri.properties, which only the CLI writes.
# PW_VERSION puts another number on a test build, so that the updater can be tried from an older
# version to a newer one on a device; a release never sets it.
version=${PW_VERSION:-$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' ../../tauri.conf.json | head -1)}
code=$(echo "$version" | awk -F. '$0 ~ /^[0-9]+\.[0-9]+\.[0-9]+$/ { print $1 * 1000000 + $2 * 1000 + $3 }')
[ -n "$code" ] || { echo "tauri.conf.json's version isn't major.minor.patch: $version" >&2; exit 1; }
printf 'tauri.android.versionName=%s\ntauri.android.versionCode=%s\n' "$version" "$code" > app/tauri.properties
libs=app/src/main/jniLibs/arm64-v8a
mkdir -p "$libs"
ln -sf "$CARGO_TARGET_DIR/aarch64-linux-android/release/libpitwall_mobile_lib.so" "$libs/"
./gradlew assembleArm64Release -x rustBuildArm64Release
./gradlew --stop >/dev/null 2>&1 || true

out=app/build/outputs/apk/arm64/release
unsigned="$out/app-arm64-release-unsigned.apk"
tools="$ANDROID_HOME/build-tools/35.0.0"
"$tools/zipalign" -f -p 4 "$unsigned" "$out/app-arm64-release-aligned.apk"
PW_KS_PASS=$(security find-generic-password -s "Pitwall Android release key" -a pitwall -w)
export PW_KS_PASS
apk="$HOME/Downloads/Pitwall-$version-arm64.apk"
"$tools/apksigner" sign --v4-signing-enabled false --ks "$HOME/.pitwall-android/pitwall-release.jks" --ks-key-alias pitwall \
  --ks-pass env:PW_KS_PASS --key-pass env:PW_KS_PASS --out "$apk" "$out/app-arm64-release-aligned.apk"
"$tools/apksigner" verify --print-certs "$apk" | head -3
# A release on GitHub (tag v<version>) carries this file alone: the app reads its version, size and
# SHA-256 from GitHub's own word on the release.
echo "$apk"
