# Minification (R8)

Release builds are shrunk with R8, code and resources, which took the APK from 26.2 MB to about 6.4 MB.
Names are kept (`-dontobfuscate`), so a stack trace can be read as it is.

The keep rules are in `app/proguard-rules.pro`. They cover what is looked up by name at run time: JNA, the
UniFFI bindings (`com.dylenq.eq.core`, set in `core/uniffi.toml`) and the Shizuku user service.

Instrumented tests run on the debug build, which is not shrunk. After changing the rules, or the JNA, UniFFI,
Shizuku or Android Gradle plugin version, build a release APK and run
`scripts/verify-release-on-emulator.sh <apk>`. It has been checked on an Android 17 arm64 emulator, not on a
phone, and the Shizuku grant has not been checked in a shrunk build.
