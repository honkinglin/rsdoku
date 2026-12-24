//! The languages of the interface.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lang {
    Chinese,
    English,
}

impl Lang {
    /// The language of the system, or English if it is another one.
    pub fn of_system() -> Self {
        sys_locale::get_locales()
            .find_map(|locale| Self::from_tag(&locale))
            .unwrap_or(Self::English)
    }

    /// Reads a tag such as `zh`, `en-US` or `zh_CN.UTF-8`.
    pub fn from_tag(tag: &str) -> Option<Self> {
        let language = tag.split(['-', '_', '.']).next()?;
        match language.to_ascii_lowercase().as_str() {
            "zh" => Some(Self::Chinese),
            "en" => Some(Self::English),
            _ => None,
        }
    }

    pub fn pick<T>(self, chinese: T, english: T) -> T {
        match self {
            Self::Chinese => chinese,
            Self::English => english,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tags() {
        for tag in ["zh", "zh-Hans-CN", "zh_TW.UTF-8", "ZH"] {
            assert_eq!(Lang::from_tag(tag), Some(Lang::Chinese));
        }
        for tag in ["en", "en-US", "en_GB.UTF-8"] {
            assert_eq!(Lang::from_tag(tag), Some(Lang::English));
        }
        for tag in ["", "C", "de-DE", "zhx"] {
            assert_eq!(Lang::from_tag(tag), None);
        }
    }
}
