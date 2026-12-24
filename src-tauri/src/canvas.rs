//! A canvas's bytes for its own web view (`plugins/pitcanvas`): asked of the Mac over the link, a
//! piece at a time, on the web view's own threads. Nothing of them is kept or written down here.

#![cfg_attr(not(target_os = "android"), allow(dead_code))]

use crate::link::Link;
use serde_json::{Value, json};
use std::sync::Arc;

/// A piece as the web view's side reads it: one line that says which file it is of (its size, its
/// kind, when it was written), then the bytes.
fn piece(reply: &Value) -> Option<Vec<u8>> {
    let bytes = pitwall_link::unb64(reply["data"].as_str()?)?;
    let head = json!({ "size": reply["size"].as_u64()?, "kind": reply["kind"].as_str()?, "stamp": reply["stamp"].as_u64()? });
    let mut out = format!("{head}\n").into_bytes();
    out.extend(bytes);
    Some(out)
}

pub fn read(link: &Arc<Link>, page: &str, path: &str, from: u64) -> Option<Vec<u8>> {
    let args = json!({ "page": page, "path": path, "from": from });
    piece(&link.call("canvas.read", args, None).ok()?)
}

#[cfg(target_os = "android")]
mod android {
    use jni::{
        JNIEnv,
        objects::{JClass, JString},
        sys::{jbyteArray, jlong},
    };
    use std::sync::Weak;

    #[unsafe(no_mangle)]
    pub extern "system" fn Java_com_aenzenith_pitcanvas_Pages_read<'local>(
        mut env: JNIEnv<'local>,
        _class: JClass<'local>,
        page: JString<'local>,
        path: JString<'local>,
        from: jlong,
    ) -> jbyteArray {
        // Never unwind into Java.
        let work = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let page: String = env.get_string(&page).ok()?.into();
            let path: String = env.get_string(&path).ok()?.into();
            let link = crate::LINK.get().and_then(Weak::upgrade)?;
            super::read(&link, &page, &path, u64::try_from(from).ok()?)
        }));
        match work {
            Ok(Some(bytes)) => env
                .byte_array_from_slice(&bytes)
                .map(|bytes| bytes.into_raw())
                .unwrap_or(std::ptr::null_mut()),
            _ => std::ptr::null_mut(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_piece_says_which_file_it_is_of() {
        let reply = json!({ "data": pitwall_link::b64(b"a\nb"), "size": 9, "kind": "image/png", "stamp": 7 });
        let made = piece(&reply).unwrap();
        let at = made.iter().position(|byte| *byte == b'\n').unwrap();
        assert_eq!(serde_json::from_slice::<Value>(&made[..at]).unwrap(), json!({ "size": 9, "kind": "image/png", "stamp": 7 }));
        assert_eq!(&made[at + 1..], b"a\nb");
        assert!(piece(&json!({ "data": "" })).is_none());
    }
}
