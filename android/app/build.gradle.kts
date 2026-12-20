import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Même numéro de version que la version Windows (package.json à la racine du dépôt)
val appVersion = (JsonSlurper().parse(rootProject.file("../package.json")) as Map<*, *>)["version"] as String
val (vMaj, vMin, vPatch) = appVersion.split(".").map { it.toInt() }

android {
    namespace = "com.koala.koalaplan"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.koala.koalaplan"
        minSdk = 29
        targetSdk = 35
        versionCode = vMaj * 10000 + vMin * 100 + vPatch
        versionName = appVersion
    }

    signingConfigs {
        create("release") {
            storeFile = file("koalaplan.jks")
            storePassword = "koalaplan"
            keyAlias = "koalaplan"
            keyPassword = "koalaplan"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { buildConfig = true }
}

// L'interface est celle de la version Windows : copiée depuis src/ à chaque construction
val copyWeb by tasks.registering(Sync::class) {
    from(rootProject.file("../src"))
    into(layout.projectDirectory.dir("src/main/assets/www"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
