plugins {
    id("com.android.library")
}

fun qgc(key: String): String = extra["qgc.$key"] as String?
    ?: error("android/qgc.properties has no $key. Run `just android` to generate it.")

android {
    namespace = "org.mavlink.qgroundcontrol.bridge"
    compileSdk = qgc("compileSdk").toInt()

    defaultConfig {
        minSdk = qgc("minSdk").toInt()
    }

    compileOptions {
        sourceCompatibility = JavaVersion.toVersion(qgc("javaVersion"))
        targetCompatibility = JavaVersion.toVersion(qgc("javaVersion"))
    }
}
