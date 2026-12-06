import fs from 'fs';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const versionName = pkg.version || '1.0.0';
const versionCode = Math.max(1, parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10));

const gradlePath = 'android/app/build.gradle';
let gradle = fs.readFileSync(gradlePath, 'utf8');

// Update version
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);

// Configure release signing
if (!gradle.includes('signingConfigs {')) {
  gradle = gradle.replace(
    /buildTypes\s*\{/,
    `signingConfigs {
        release {
            storeFile file("altumsign-release.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEYSTORE_PASSWORD")
        }
    }

    buildTypes {`
  );
}

// Attach signing ONLY inside buildTypes.release
gradle = gradle.replace(
  /(buildTypes\s*\{[\s\S]*?release\s*\{)/,
  '$1\n            signingConfig signingConfigs.release'
);

fs.writeFileSync(gradlePath, gradle);

console.log(`Configured Android release: v${versionName} (versionCode ${versionCode})`);
