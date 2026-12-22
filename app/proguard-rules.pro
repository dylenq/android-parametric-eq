# See docs/MINIFICATION.md. Instrumented tests run on the debug build, so re-check a release APK
# with scripts/verify-release-on-emulator.sh after changing these rules or the JNA or UniFFI version.

# Open source: shrink, but keep names, so a stack trace in a bug report can be read as it is.
-dontobfuscate

# JNA's native code looks up its own classes, fields and methods by name.
-keep class com.sun.jna.** { *; }
-keep class * implements com.sun.jna.** { *; }
-keepclassmembers class * extends com.sun.jna.** { *; }
# Desktop-only parts of JNA.
-dontwarn java.awt.**

# UniFFI bindings (package set in core/uniffi.toml): JNA reads structure fields and calls callbacks by reflection.
-keep class com.dylenq.eq.core.** { *; }

# Shizuku creates the user service by class name in its own process.
-keep class com.dylenq.eq.shizuku.GrantService { <init>(...); public *; }
