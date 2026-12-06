import fs from 'fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const versionName = pkg.version || '1.0.0';
const versionCode = Math.max(1, parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10));

const gradlePath = 'android/app/build.gradle';
let gradle = fs.readFileSync(gradlePath, 'utf8');

// 1. Update versionCode & versionName so Android always allows in-place updates
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

// 2. Inject persistent release signingConfig
const signingBlock = `signingConfigs {
        release {
            storeFile file("altumsign-release.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {`;

if (!gradle.includes('signingConfigs {')) {
  gradle = gradle.replace('buildTypes {', signingBlock);
}

if (!gradle.includes('signingConfig signingConfigs.release')) {
  gradle = gradle.replace(
    /release\s*\{/,
    'release {\n            signingConfig signingConfigs.release'
  );
}

fs.writeFileSync(gradlePath, gradle);
console.log(`Configured Android release: v${versionName} (versionCode ${versionCode})`);
