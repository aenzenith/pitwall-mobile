#!/bin/sh
# Direct Gradle builds have no running Tauri CLI to supply the Android environment.
# Generate its bindings and compile the debug library before Gradle reads settings.
set -eu
cd "$(dirname "$0")"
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
cargo build --locked --lib --target aarch64-linux-android
cd gen/android
libs=app/src/main/jniLibs/arm64-v8a
mkdir -p "$libs"
ln -sf "$CARGO_TARGET_DIR/aarch64-linux-android/debug/libpitwall_mobile_lib.so" "$libs/"
./gradlew assembleArm64Debug -x rustBuildArm64Debug
