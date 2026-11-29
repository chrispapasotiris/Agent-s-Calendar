#!/usr/bin/env node
/** Wire the Orbit in-app updater (native APK download + progress notification +
 *  system installer hand-off) into the generated Capacitor Android project.
 *  Run after `npx cap add android` and before the Gradle build.
 */
import { readFile, writeFile, mkdir, copyFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const androidDir = join(here, 'android');
const javaDir = join(androidDir, 'app', 'src', 'main', 'java', 'app', 'orbit', 'calendar');
const resDir = join(androidDir, 'app', 'src', 'main', 'res');
const manifestPath = join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

try { await access(manifestPath); } catch {
  console.error('Android platform not found. Run "npx cap add android" first.');
  process.exit(1);
}

// 1. Plugin source.
await mkdir(javaDir, { recursive: true });
await copyFile(join(here, 'plugin', 'OrbitUpdaterPlugin.java'), join(javaDir, 'OrbitUpdaterPlugin.java'));
console.log('✔ OrbitUpdaterPlugin.java installed');

// 1b. Real file saving (backups / .orbitsync / ICS). Android WebView drops
//     <a download> blob URLs silently, so backups must go through SAF.
await copyFile(join(here, 'plugin', 'OrbitFilesPlugin.java'), join(javaDir, 'OrbitFilesPlugin.java'));
console.log('✔ OrbitFilesPlugin.java installed (verifiable SAF backups)');

// 2. Register the plugin in MainActivity (Capacitor 6 registerPlugin before super.onCreate).
const mainActivity = `package app.orbit.calendar;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OrbitUpdaterPlugin.class);
        registerPlugin(OrbitFilesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
await writeFile(join(javaDir, 'MainActivity.java'), mainActivity);
console.log('✔ MainActivity registers OrbitUpdater + OrbitFiles');

// 3. FileProvider paths so the downloaded APK can be handed to the installer.
const xmlDir = join(resDir, 'xml');
await mkdir(xmlDir, { recursive: true });
await writeFile(join(xmlDir, 'orbit_updater_paths.xml'), `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-files-path name="orbit_updates" path="updates/" />
    <cache-path name="orbit_cache" path="." />
    <cache-path name="orbit_shared" path="shared/" />
</paths>
`);
console.log('✔ FileProvider paths written');

// 4. Manifest: install permission + FileProvider declaration.
let xml = await readFile(manifestPath, 'utf8');
if (!xml.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  xml = xml.replace(/(<manifest\b[^>]*>)/, '$1\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />');
}
if (!xml.includes('.orbitupdater')) {
  const provider = `
        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.orbitupdater"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/orbit_updater_paths" />
        </provider>
`;
  xml = xml.replace(/<\/application>/, provider + '    </application>');
}
await writeFile(manifestPath, xml);
console.log('✔ Manifest has REQUEST_INSTALL_PACKAGES + Orbit FileProvider');

// 5. FileProvider lives in androidx.core; make the dependency explicit so the
//    plugin compiles even if Capacitor changes its transitive dependencies.
const gradlePath = join(androidDir, 'app', 'build.gradle');
let gradle = await readFile(gradlePath, 'utf8');
if (!gradle.includes('androidx.core:core:')) {
  gradle = gradle.replace(/dependencies\s*\{/, 'dependencies {\n    implementation "androidx.core:core:1.13.1"');
  await writeFile(gradlePath, gradle);
  console.log('✔ androidx.core dependency ensured for FileProvider');
}
