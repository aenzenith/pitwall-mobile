# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile
# ML Kit (the pairing QR scan) finds its parts by name at start (ComponentDiscovery reads the
# registrars from the manifest and calls their no-argument constructors): R8 must keep those.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
-keep class com.google.mlkit.**.internal.*Registrar { <init>(); }
# The push service's news line is found in the Rust library by its name
# (`Java_com_aenzenith_pitwall_NewsLine_recent`): R8 must keep the class's and the method's names.
-keepclasseswithmembernames,includedescriptorclasses class com.aenzenith.pitwall.NewsLine {
    native <methods>;
}
