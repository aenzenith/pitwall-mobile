//! Native calls only. No webview command should be able to export a key or sign arbitrary bytes.
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use tauri::{
    Manager, Runtime,
    plugin::{Builder, TauriPlugin},
};

pub struct Pitkeys<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: tauri::plugin::PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    marker: std::marker::PhantomData<fn() -> R>,
}

pub trait PitkeysExt<R: Runtime>: Manager<R> {
    fn pitkeys(&self) -> &Pitkeys<R> {
        self.state::<Pitkeys<R>>().inner()
    }
}

impl<R: Runtime, T: Manager<R>> PitkeysExt<R> for T {}

type Result<T> = std::result::Result<T, String>;

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct PublicKey {
    public_key: String,
}
#[derive(serde::Deserialize)]
struct Signature {
    signature: String,
}
#[derive(serde::Deserialize)]
struct Wrapped {
    blob: String,
}
#[derive(serde::Deserialize)]
struct Plain {
    data: String,
}

impl<R: Runtime> Pitkeys<R> {
    #[cfg(target_os = "android")]
    fn invoke<T: DeserializeOwned>(&self, command: &str, args: Value) -> Result<T> {
        self.handle
            .run_mobile_plugin(command, args)
            .map_err(|e| e.to_string())
    }

    #[cfg(not(target_os = "android"))]
    fn invoke<T: DeserializeOwned>(&self, _: &str, _: Value) -> Result<T> {
        Err("Android Keystore unavailable".into())
    }

    pub fn device_secure(&self) -> Result<bool> {
        self.invoke("deviceSecure", json!({}))
    }
    pub fn act_key_create(&self, alias: &str) -> Result<String> {
        Ok(self
            .invoke::<PublicKey>("actKeyCreate", json!({ "alias": alias }))?
            .public_key)
    }
    pub fn act_sign(&self, alias: &str, data: &str, title: &str, subtitle: &str) -> Result<String> {
        Ok(self
            .invoke::<Signature>(
                "actSign",
                json!({
                    "alias": alias, "data": data, "title": title, "subtitle": subtitle
                }),
            )?
            .signature)
    }
    pub fn wrap_key_create(&self, alias: &str) -> Result<()> {
        self.invoke("wrapKeyCreate", json!({ "alias": alias }))
    }
    pub fn wrap(&self, alias: &str, data: &str) -> Result<String> {
        Ok(self
            .invoke::<Wrapped>("wrap", json!({ "alias": alias, "data": data }))?
            .blob)
    }
    pub fn unwrap(&self, alias: &str, blob: &str, title: &str) -> Result<String> {
        Ok(self
            .invoke::<Plain>(
                "unwrap",
                json!({ "alias": alias, "blob": blob, "title": title }),
            )?
            .data)
    }
    /// The system's sheet alone, bound to no key: the app's lock.
    pub fn unlock(&self, title: &str) -> Result<()> {
        self.invoke("unlock", json!({ "title": title }))
    }

    /// The news key's wrapping key (`NewsKey` in the plugin): AES like `wrap_key_create`'s, but
    /// usable with no fingerprint, so the push service can unwrap the news key while the phone is
    /// locked. What it wraps can name projects and nothing more.
    pub fn news_key_create(&self, alias: &str) -> Result<()> {
        self.invoke("newsKeyCreate", json!({ "alias": alias }))
    }
    pub fn news_wrap(&self, alias: &str, data: &str) -> Result<String> {
        Ok(self
            .invoke::<Wrapped>("newsWrap", json!({ "alias": alias, "data": data }))?
            .blob)
    }
    pub fn delete_keys(&self, prefix: &str) -> Result<()> {
        self.invoke("deleteKeys", json!({ "prefix": prefix }))
    }
    pub fn secure_window(&self, on: bool) -> Result<()> {
        self.invoke("secureWindow", json!({ "on": on }))
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("pitkeys")
        .setup(|app, _api| {
            app.manage(Pitkeys::<R> {
                #[cfg(target_os = "android")]
                handle: _api.register_android_plugin("com.aenzenith.pitkeys", "PitkeysPlugin")?,
                #[cfg(not(target_os = "android"))]
                marker: std::marker::PhantomData,
            });
            Ok(())
        })
        .build()
}
