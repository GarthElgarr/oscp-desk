export type HashGuess = {
  name: string;
  hashcatMode: string | null;
  johnFormat: string | null;
  confidence: "high" | "medium" | "low";
  note: string;
  hashcatCommand: string;
  johnCommand: string;
};

export type HashIdentifyResult = {
  input: string;
  length: number;
  charset: string;
  guesses: HashGuess[];
  note: string;
};

export const HASH_FILE = "hash.txt";
export const WORDLIST_FILE = "wordlist.txt";

type Spec = Omit<HashGuess, "hashcatCommand" | "johnCommand">;

function guess(
  name: string,
  hashcatMode: string | null,
  johnFormat: string | null,
  confidence: Spec["confidence"],
  note: string,
): Spec {
  return { name, hashcatMode, johnFormat, confidence, note };
}

export function hashcatExample(mode: string | null): string {
  if (!mode) return "";
  return "hashcat -m " + mode + " " + HASH_FILE + " " + WORDLIST_FILE;
}

export function johnExample(format: string | null): string {
  if (!format) return "";
  return "john --format=" + format + " --wordlist=" + WORDLIST_FILE + " " + HASH_FILE;
}

function finish(specs: Spec[]): HashGuess[] {
  return specs.map((spec) => ({
    ...spec,
    hashcatCommand: hashcatExample(spec.hashcatMode),
    johnCommand: johnExample(spec.johnFormat),
  }));
}

function charsetOf(value: string): string {
  const kinds: string[] = [];
  if (/[0-9]/.test(value)) kinds.push("digits");
  if (/[a-f]/.test(value)) kinds.push("lower hex");
  if (/[A-F]/.test(value)) kinds.push("upper hex");
  if (/[g-z]/.test(value)) kinds.push("lower letters");
  if (/[G-Z]/.test(value)) kinds.push("upper letters");
  if (/[./]/.test(value)) kinds.push("./");
  if (/[+/=]/.test(value)) kinds.push("base64 symbols");
  if (/[$:*]/.test(value)) kinds.push("$ : *");
  if (/[^0-9A-Za-z./+=$*:-]/.test(value)) kinds.push("other symbols");
  return kinds.join(", ") || "empty";
}

const HEX = /^[0-9a-fA-F]+$/;

function hexGuesses(value: string): Spec[] | null {
  if (!HEX.test(value)) return null;
  const len = value.length;
  if (len === 8) {
    return [
      guess(
        "CRC32",
        "11500",
        "crc32",
        "medium",
        "8 hex characters. Could also be a short checksum or an Adler-32.",
      ),
      guess("Adler-32", null, null, "low", "Same length as CRC32."),
    ];
  }
  if (len === 16) {
    if (/^[0-9a-f]{16}$/.test(value)) {
      return [
        guess(
          "MySQL323",
          "200",
          "mysql",
          "medium",
          "16 hex characters, the old MySQL PASSWORD() hash.",
        ),
        guess(
          "Half of an MD5 / LM half",
          null,
          null,
          "low",
          "Could be one 8-byte half of a longer hash.",
        ),
      ];
    }
    return [
      guess("16 hex characters", null, null, "low", "Upper-case 16 hex is unusual for MySQL323."),
    ];
  }
  if (len === 32) {
    return [
      guess("MD5", "0", "raw-md5", "medium", "32 hex characters. The most common 32-hex hash."),
      guess(
        "NTLM",
        "1000",
        "NT",
        "medium",
        "Same 32 hex as MD5. Likely if it came from SAM, NTDS.dit or secretsdump.",
      ),
      guess("MD4", "900", "raw-md4", "low", "Same 32 hex. NTLM is MD4 of the UTF-16 password."),
      guess(
        "LM",
        "3000",
        "LM",
        "low",
        "An LM hash is two 8-byte halves stored as 32 hex, often ending in aad3b435b51404ee.",
      ),
      guess("RIPEMD-128", "6000", "ripemd-128", "low", "Same 32 hex."),
    ];
  }
  if (len === 40) {
    return [
      guess("SHA-1", "100", "raw-sha1", "medium", "40 hex characters."),
      guess("RIPEMD-160", "6000", "ripemd-160", "low", "Same 40 hex."),
      guess(
        "MySQL 4.1/5 (SHA1(SHA1()))",
        "300",
        "mysql-sha1",
        "low",
        "Same 40 hex, usually written with a leading *.",
      ),
    ];
  }
  if (len === 56) {
    return [
      guess("SHA-224", "1300", "raw-sha224", "medium", "56 hex characters."),
      guess("SHA3-224", "17300", null, "low", "Same 56 hex."),
    ];
  }
  if (len === 64) {
    return [
      guess("SHA-256", "1400", "raw-sha256", "medium", "64 hex characters."),
      guess("SHA3-256", "17400", null, "low", "Same 64 hex."),
      guess("BLAKE2s-256", null, "blake2s-256", "low", "Same 64 hex."),
      guess("GOST R 34.11-94", "6900", "gost", "low", "Same 64 hex."),
    ];
  }
  if (len === 96) {
    return [
      guess("SHA-384", "10800", "raw-sha384", "medium", "96 hex characters."),
      guess("SHA3-384", "17500", null, "low", "Same 96 hex."),
    ];
  }
  if (len === 128) {
    return [
      guess("SHA-512", "1700", "raw-sha512", "medium", "128 hex characters."),
      guess("SHA3-512", "17600", null, "low", "Same 128 hex."),
      guess("Whirlpool", "6100", "whirlpool", "low", "Same 128 hex."),
      guess("BLAKE2b-512", "600", "blake2b-512", "low", "Same 128 hex."),
    ];
  }
  return [
    guess(
      len + " hex characters",
      null,
      null,
      "low",
      "Hex, but not a length that matches a common raw hash.",
    ),
  ];
}

function prefixed(value: string): Spec[] | null {
  const rules: { re: RegExp; specs: Spec[] }[] = [
    {
      re: /^\$2[abxy]\$\d{2}\$[./A-Za-z0-9]{53}$/,
      specs: [
        guess(
          "bcrypt",
          "3200",
          "bcrypt",
          "high",
          "Starts with $2a$, $2b$, $2x$ or $2y$ and is 60 characters.",
        ),
      ],
    },
    {
      re: /^\$(2[abxy])\$/,
      specs: [
        guess(
          "bcrypt (wrong length)",
          "3200",
          "bcrypt",
          "low",
          "Looks like bcrypt but is not the full 60 characters. Check for a cut-off paste.",
        ),
      ],
    },
    {
      re: /^\$1\$[^$]{0,8}\$[./A-Za-z0-9]{22}$/,
      specs: [
        guess("md5crypt ($1$)", "500", "md5crypt", "high", "Unix MD5 crypt from /etc/shadow."),
      ],
    },
    {
      re: /^\$apr1\$[^$]{0,8}\$[./A-Za-z0-9]{22}$/,
      specs: [guess("Apache apr1 MD5 ($apr1$)", "1600", "md5apr1", "high", "Apache htpasswd MD5.")],
    },
    {
      re: /^\$5\$(rounds=\d+\$)?[^$]{0,16}\$[./A-Za-z0-9]{43}$/,
      specs: [
        guess(
          "sha256crypt ($5$)",
          "7400",
          "sha256crypt",
          "high",
          "Unix SHA-256 crypt from /etc/shadow.",
        ),
      ],
    },
    {
      re: /^\$6\$(rounds=\d+\$)?[^$]{0,16}\$[./A-Za-z0-9]{86}$/,
      specs: [
        guess(
          "sha512crypt ($6$)",
          "1800",
          "sha512crypt",
          "high",
          "Unix SHA-512 crypt from /etc/shadow.",
        ),
      ],
    },
    {
      re: /^\$(y|gy)\$/,
      specs: [
        guess(
          "yescrypt ($y$)",
          null,
          "yescrypt",
          "high",
          "Modern Linux crypt. John handles it; hashcat has no common mode for it.",
        ),
      ],
    },
    {
      re: /^\$7\$/,
      specs: [guess("scrypt ($7$)", "8900", "scrypt", "high", "scrypt crypt.")],
    },
    {
      re: /^\$argon2(id|i|d)\$/,
      specs: [
        guess("Argon2", null, "argon2", "high", "Argon2 password hash. John has argon2 formats."),
      ],
    },
    {
      re: /^\$P\$[./A-Za-z0-9]{31}$/,
      specs: [
        guess(
          "phpass / WordPress ($P$)",
          "400",
          "phpass",
          "high",
          "WordPress and phpBB portable hash.",
        ),
      ],
    },
    {
      re: /^\$H\$[./A-Za-z0-9]{31}$/,
      specs: [guess("phpass / phpBB3 ($H$)", "400", "phpass", "high", "phpBB3 portable hash.")],
    },
    {
      re: /^\$S\$[./A-Za-z0-9]{52}$/,
      specs: [
        guess("Drupal 7 ($S$)", "7900", "drupal7", "high", "Drupal 7 SHA-512 phpass variant."),
      ],
    },
    {
      re: /^\$krb5tgs\$23\*/,
      specs: [guess("Kerberos 5 TGS-REP etype 23", "13100", "krb5tgs", "high", "Kerberoast hash.")],
    },
    {
      re: /^\$krb5tgs\$17\*/,
      specs: [
        guess("Kerberos 5 TGS-REP etype 17", "19600", "krb5tgs", "high", "AES128 Kerberoast hash."),
      ],
    },
    {
      re: /^\$krb5tgs\$18\*/,
      specs: [
        guess("Kerberos 5 TGS-REP etype 18", "19700", "krb5tgs", "high", "AES256 Kerberoast hash."),
      ],
    },
    {
      re: /^\$krb5asrep\$23\*/,
      specs: [
        guess("Kerberos 5 AS-REP etype 23", "18200", "krb5asrep", "high", "AS-REP roast hash."),
      ],
    },
    {
      re: /^\$krb5pa\$23\*/,
      specs: [
        guess("Kerberos 5 PA etype 23", "7500", "krb5pa-md5", "high", "Kerberos pre-auth hash."),
      ],
    },
    {
      re: /^\$DCC2\$/,
      specs: [
        guess(
          "Domain Cached Credentials 2 (MSCash2)",
          "2100",
          "mscash2",
          "high",
          "Cached domain logon hash.",
        ),
      ],
    },
    {
      re: /^\$keepass\$/,
      specs: [guess("KeePass database", "13400", "keepass", "high", "KeePass 1/2 database hash.")],
    },
    {
      re: /^\$office\$\*2007\*/,
      specs: [guess("MS Office 2007", "9400", null, "high", "Office 2007 document hash.")],
    },
    {
      re: /^\$office\$\*2010\*/,
      specs: [guess("MS Office 2010", "9500", null, "high", "Office 2010 document hash.")],
    },
    {
      re: /^\$office\$\*2013\*/,
      specs: [guess("MS Office 2013", "9600", null, "high", "Office 2013 document hash.")],
    },
    {
      re: /^\$pkzip2?\$/,
      specs: [
        guess(
          "PKZIP",
          "17200",
          "pkzip",
          "medium",
          "ZIP archive hash. The exact mode depends on the compression and number of files.",
        ),
      ],
    },
    {
      re: /^\$zip2\$/,
      specs: [guess("WinZip", "13600", "zip", "medium", "WinZip AES archive hash.")],
    },
    {
      re: /^\$7z\$/,
      specs: [guess("7-Zip", "11600", "7z", "high", "7-Zip archive hash.")],
    },
    {
      re: /^\$rar5\$/,
      specs: [guess("RAR5", "13000", "rar5", "high", "RAR5 archive hash.")],
    },
    {
      re: /^\$RAR3\$/,
      specs: [guess("RAR3", "12500", "rar", "high", "RAR3 archive hash.")],
    },
    {
      re: /^\$pdf\$/,
      specs: [
        guess(
          "PDF",
          null,
          "pdf",
          "medium",
          "PDF hash. The hashcat mode depends on the PDF revision (10400-10700).",
        ),
      ],
    },
    {
      re: /^\$sshng\$/,
      specs: [guess("SSH private key", "22911", "ssh", "high", "Encrypted SSH private key.")],
    },
    {
      re: /^\$NT\$[0-9a-fA-F]{32}$/,
      specs: [
        guess(
          "NTLM ($NT$)",
          "1000",
          "NT",
          "high",
          "John-style NT hash. Hashcat wants the 32 hex without $NT$.",
        ),
      ],
    },
    {
      re: /^sha1\$[0-9a-zA-Z]+\$[0-9a-fA-F]{40}$/,
      specs: [guess("Django SHA-1", "124", "django", "high", "Django sha1$salt$hash.")],
    },
    {
      re: /^pbkdf2_sha256\$/,
      specs: [
        guess("Django PBKDF2-SHA256", "10000", "django", "high", "Django default password hash."),
      ],
    },
    {
      re: /^md5\$[0-9a-zA-Z]+\$[0-9a-fA-F]{32}$/,
      specs: [
        guess("md5($pass.$salt) / Joomla", "10", "dynamic_4", "medium", "md5$salt$hash form."),
      ],
    },
    {
      re: /^\{SSHA\}/,
      specs: [guess("LDAP {SSHA}", "111", "ssha", "high", "Salted SHA-1 in base64, LDAP form.")],
    },
    {
      re: /^\{SHA\}/,
      specs: [guess("LDAP {SHA}", "101", "nsldap", "high", "SHA-1 in base64, LDAP form.")],
    },
    {
      re: /^\{MD5\}/,
      specs: [guess("LDAP {MD5}", "9900", null, "high", "MD5 in base64, LDAP form.")],
    },
    {
      re: /^\*[0-9a-fA-F]{40}$/,
      specs: [
        guess(
          "MySQL 4.1/5 (SHA1(SHA1()))",
          "300",
          "mysql-sha1",
          "high",
          "MySQL password hash with the leading *.",
        ),
      ],
    },
    {
      re: /^0x0100[0-9a-fA-F]{48}$/,
      specs: [guess("MSSQL 2005", "132", "mssql05", "high", "MSSQL hash starting 0x0100.")],
    },
    {
      re: /^0x0200[0-9a-fA-F]{48}$/,
      specs: [guess("MSSQL 2012/2014", "1731", "mssql12", "high", "MSSQL hash starting 0x0200.")],
    },
  ];
  for (const rule of rules) {
    if (rule.re.test(value)) return rule.specs;
  }
  return null;
}

function structured(value: string): Spec[] | null {
  // NetNTLMv2: user::domain:challenge:response:blob
  const ntlmv2 = value.match(
    /^([^:]*):([^:]*):([^:]*):([0-9a-fA-F]{16}):([0-9a-fA-F]{32}):([0-9a-fA-F]+)$/,
  );
  if (ntlmv2)
    return [
      guess(
        "NetNTLMv2",
        "5600",
        "netntlmv2",
        "high",
        "Responder / NTLM relay capture. Keep the whole line.",
      ),
    ];
  const ntlmv1 = value.match(
    /^([^:]*):([^:]*):([0-9a-fA-F]{48}):([0-9a-fA-F]{48}):([0-9a-fA-F]{16}):([0-9a-fA-F]+)$/,
  );
  if (ntlmv1)
    return [
      guess("NetNTLMv1", "5500", "netntlm", "high", "Responder capture, v1. Keep the whole line."),
    ];

  // secretsdump: user:rid:lm:nt:::
  const dump = value.match(/^(.+?):(\d+):([0-9a-fA-F]{32}):([0-9a-fA-F]{32}):*$/);
  if (dump) {
    return [
      guess(
        "NTLM (secretsdump line)",
        "1000",
        "NT",
        "high",
        "Hashcat -m 1000 wants only the NT part (the 4th field): " +
          dump[4].toLowerCase() +
          ". John wants user:$NT$" +
          dump[4].toLowerCase() +
          ".",
      ),
    ];
  }

  // shadow: user:$id$...
  const shadow = value.match(/^([^:\s]+):(\$[^:]+)(:.*)?$/);
  if (shadow && shadow[2].startsWith("$")) {
    const inner = prefixed(shadow[2]);
    if (inner) {
      return inner.map((spec) => ({
        ...spec,
        note: spec.note + " Taken from a shadow-style user:hash line.",
      }));
    }
  }

  // user:hash
  const pair = value.match(/^([^:\s]+):([^:\s]+)$/);
  if (pair) {
    const inner = identifySpecs(pair[2]);
    if (inner.length && !inner[0].name.startsWith("Unknown")) {
      return inner.map((spec) => ({
        ...spec,
        confidence: spec.confidence === "high" ? "high" : spec.confidence,
        note: spec.note + " Taken from a user:hash line.",
      }));
    }
  }

  // hash:salt
  const salted = value.match(/^([0-9a-fA-F]+):([^:\s]+)$/);
  if (salted) {
    const len = salted[1].length;
    if (len === 32) {
      return [
        guess(
          "md5($pass.$salt)",
          "10",
          "dynamic_4",
          "medium",
          "32 hex with a salt after the colon.",
        ),
        guess("md5($salt.$pass)", "20", "dynamic_6", "medium", "Same shape, salt hashed first."),
      ];
    }
    if (len === 40) {
      return [
        guess(
          "sha1($pass.$salt)",
          "110",
          "dynamic_24",
          "medium",
          "40 hex with a salt after the colon.",
        ),
        guess("sha1($salt.$pass)", "120", "dynamic_25", "medium", "Same shape, salt hashed first."),
      ];
    }
    if (len === 64) {
      return [
        guess(
          "sha256($pass.$salt)",
          "1410",
          "dynamic_62",
          "medium",
          "64 hex with a salt after the colon.",
        ),
        guess(
          "sha256($salt.$pass)",
          "1420",
          "dynamic_61",
          "medium",
          "Same shape, salt hashed first.",
        ),
      ];
    }
  }
  return null;
}

function identifySpecs(value: string): Spec[] {
  const pre = prefixed(value);
  if (pre) return pre;
  const st = structured(value);
  if (st) return st;
  const hex = hexGuesses(value);
  if (hex) return hex;
  if (/^[./A-Za-z0-9]{13}$/.test(value)) {
    return [
      guess(
        "DES crypt",
        "1500",
        "descrypt",
        "medium",
        "13 characters of ./0-9A-Za-z, the traditional Unix crypt.",
      ),
    ];
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length % 4 === 0 && value.length >= 20) {
    return [
      guess(
        "base64-encoded hash or data",
        null,
        null,
        "low",
        "Looks like base64. Decode it first; LDAP {SHA} and {SSHA} hashes look like this.",
      ),
    ];
  }
  return [
    guess(
      "Unknown",
      null,
      null,
      "low",
      "No common hash format matched. Check the length, the prefix, and where it came from.",
    ),
  ];
}

/** Use the first non-empty line, trimmed. */
export function firstHashLine(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) return trimmed;
  }
  return "";
}

export function identifyHash(text: string): HashIdentifyResult {
  const input = firstHashLine(text);
  if (!input)
    return {
      input: "",
      length: 0,
      charset: "empty",
      guesses: [],
      note: "Paste a hash to identify it.",
    };
  const guesses = finish(identifySpecs(input));
  const lines = text.split(/\r?\n/).filter((line) => line.trim()).length;
  const note =
    lines > 1
      ? "More than one line pasted. Only the first line is identified here; the identify builder handles mixed pastes."
      : "Length and character set only narrow it down. Where the hash came from is the best clue.";
  return { input, length: input.length, charset: charsetOf(input), guesses, note };
}
