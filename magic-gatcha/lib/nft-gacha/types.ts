/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/nft_gacha.json`.
 */
export type NftGacha = {
  "address": "GACHAwq4s6Htz8WnCNQGZJT5CrdscojDyiNwY725A6Nk",
  "metadata": {
    "name": "nftGacha",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "On-chain NFT gacha (MagicBlock VRF + Hydra)"
  },
  "instructions": [
    {
      "name": "addOperator",
      "discriminator": [
        149,
        142,
        187,
        68,
        33,
        250,
        87,
        105
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "arg",
                "path": "operator"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "operator",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "awardFreeSpins",
      "docs": [
        "Sets the user's free-spin balance to exactly `count`; 0 revokes."
      ],
      "discriminator": [
        99,
        92,
        238,
        244,
        24,
        22,
        237,
        132
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "user"
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  102,
                  101,
                  114,
                  114,
                  97,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "count",
          "type": "u64"
        }
      ]
    },
    {
      "name": "buyback",
      "discriminator": [
        106,
        117,
        64,
        30,
        56,
        69,
        7,
        45
      ],
      "accounts": [
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "userAta",
          "writable": true
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "vaultAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "vaultAuthority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "bucket",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "deliver",
      "discriminator": [
        250,
        131,
        222,
        57,
        211,
        229,
        209,
        147
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "ripTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "ripTicket"
              }
            ]
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "vaultAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "vaultAuthority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "userAta",
          "writable": true
        },
        {
          "name": "user",
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "instructions",
          "address": "Sysvar1nstructions1111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "depositPrize",
      "discriminator": [
        245,
        164,
        83,
        19,
        96,
        75,
        73,
        130
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "operatorRecord",
          "docs": [
            "Present when the signer is an operator; the admin passes `None`."
          ],
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "authorityAta",
          "writable": true
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "vaultAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "vaultAuthority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "bucket",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "tier",
          "type": "u8"
        },
        {
          "name": "referencePrice",
          "type": "u64"
        },
        {
          "name": "rarityRank",
          "type": "u32"
        }
      ]
    },
    {
      "name": "growBucket",
      "discriminator": [
        210,
        222,
        234,
        191,
        215,
        5,
        119,
        114
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "docs": [
            "Present when the signer is an operator; the admin passes `None`."
          ],
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "bucket",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "tier",
          "type": "u8"
        }
      ]
    },
    {
      "name": "initBucket",
      "discriminator": [
        237,
        69,
        61,
        218,
        18,
        60,
        21,
        236
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "bucket",
          "docs": [
            "size chosen per tier (so each tier only pays rent for its own capacity)."
          ],
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "tier",
          "type": "u8"
        }
      ]
    },
    {
      "name": "initReferralProfile",
      "discriminator": [
        56,
        110,
        193,
        182,
        94,
        157,
        106,
        79
      ],
      "accounts": [
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "profile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  102,
                  101,
                  114,
                  114,
                  97,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "referrer",
          "type": {
            "option": "pubkey"
          }
        }
      ]
    },
    {
      "name": "initializeConfig",
      "discriminator": [
        208,
        127,
        21,
        1,
        194,
        190,
        196,
        70
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "creator"
              },
              {
                "kind": "arg",
                "path": "nonce"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "nonce",
          "type": "u64"
        },
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "initializeArgs"
            }
          }
        }
      ]
    },
    {
      "name": "movePrize",
      "docs": [
        "Re-tier a pooled prize in place; the NFT never leaves the vault.",
        "`bucket_index` is an untrusted hint at the mint's position in the",
        "source bucket; pass `None` to fall back to the scan."
      ],
      "discriminator": [
        7,
        43,
        209,
        192,
        138,
        206,
        20,
        99
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "docs": [
            "Present when the signer is an operator; the admin passes `None`."
          ],
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "prize_record.mint",
                "account": "prizeRecord"
              }
            ]
          }
        },
        {
          "name": "sourceBucket",
          "docs": [
            "Derived from the record's current tier, so the caller cannot pick it."
          ],
          "writable": true
        },
        {
          "name": "destinationBucket",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "newTier",
          "type": "u8"
        },
        {
          "name": "bucketIndex",
          "type": {
            "option": "u32"
          }
        }
      ]
    },
    {
      "name": "operatorWithdrawTreasury",
      "discriminator": [
        18,
        180,
        159,
        183,
        189,
        71,
        24,
        4
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "destination",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "lamports",
          "type": "u64"
        }
      ]
    },
    {
      "name": "reclaimCrank",
      "discriminator": [
        42,
        79,
        147,
        178,
        247,
        26,
        222,
        247
      ],
      "accounts": [
        {
          "name": "config"
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "crank",
          "docs": [
            "in the handler against this config's treasury."
          ],
          "writable": true
        },
        {
          "name": "hydraProgram",
          "address": "Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea"
        }
      ],
      "args": []
    },
    {
      "name": "refund",
      "discriminator": [
        2,
        96,
        183,
        251,
        63,
        208,
        46,
        46
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "ripTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "ripTicket"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "user",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "removeOperator",
      "discriminator": [
        84,
        183,
        126,
        251,
        137,
        150,
        214,
        134
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "operator_record.authority",
                "account": "operatorRecord"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "rip",
      "discriminator": [
        222,
        22,
        191,
        108,
        79,
        230,
        48,
        157
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "ticket",
          "docs": [
            "The nonce is client-chosen so concurrent rips never contend on the",
            "global `config.rip_nonce`; `claim_pda` still rejects reuse."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "payer"
              },
              {
                "kind": "arg",
                "path": "ticketNonce"
              }
            ]
          }
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "bucketCommon",
          "docs": [
            "The four tier buckets, forwarded to the callback so it can select + remove."
          ]
        },
        {
          "name": "bucketRare"
        },
        {
          "name": "bucketEpic"
        },
        {
          "name": "bucketLegendary"
        },
        {
          "name": "crank"
        },
        {
          "name": "hydraProgram",
          "address": "Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea"
        },
        {
          "name": "programIdentity",
          "docs": [
            "Declared explicitly (rather than left to `#[vrf]`, which injects a bare",
            "`bump`) so the constraint costs one `create_program_address` instead of",
            "a full bump search."
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "clientSeed",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "ticketNonce",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setBuyback",
      "discriminator": [
        25,
        230,
        211,
        170,
        192,
        101,
        115,
        219
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "operatorRecord",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "admin"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "buybackBps",
          "type": "u16"
        },
        {
          "name": "buybackPaused",
          "type": "bool"
        }
      ]
    },
    {
      "name": "setPaused",
      "discriminator": [
        91,
        60,
        125,
        192,
        176,
        225,
        166,
        218
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "operatorRecord",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "admin"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "paused",
          "type": "bool"
        }
      ]
    },
    {
      "name": "settleRip",
      "discriminator": [
        78,
        51,
        168,
        151,
        57,
        124,
        251,
        86
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "docs": [
            "Scoped VRF identity PDA, bound to this program. Its presence as a signer proves",
            "the callback was issued by the VRF program for this program."
          ],
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "ripTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "ripTicket"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "bucketCommon",
          "writable": true
        },
        {
          "name": "bucketRare",
          "writable": true
        },
        {
          "name": "bucketEpic",
          "writable": true
        },
        {
          "name": "bucketLegendary",
          "writable": true
        },
        {
          "name": "crank",
          "writable": true
        },
        {
          "name": "hydraProgram",
          "address": "Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "settleTurbo",
      "discriminator": [
        160,
        220,
        180,
        62,
        171,
        21,
        137,
        192
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "docs": [
            "Scoped VRF identity PDA, bound to this program. Its presence as a signer proves",
            "the callback was issued by the VRF program for this program."
          ],
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  117,
                  114,
                  98,
                  111
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "turboTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "turboTicket"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "bucketCommon",
          "writable": true
        },
        {
          "name": "bucketRare",
          "writable": true
        },
        {
          "name": "bucketEpic",
          "writable": true
        },
        {
          "name": "bucketLegendary",
          "writable": true
        },
        {
          "name": "hydraProgram",
          "address": "Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "turboDeliver",
      "discriminator": [
        65,
        119,
        151,
        134,
        91,
        8,
        118,
        227
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  117,
                  114,
                  98,
                  111
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "turboTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "turboTicket"
              }
            ]
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "vaultAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "vaultAuthority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "userAta",
          "writable": true
        },
        {
          "name": "user",
          "docs": [
            "rent when the last attempt resolves."
          ],
          "writable": true
        },
        {
          "name": "mint"
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "instructions",
          "address": "Sysvar1nstructions1111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "attemptIndex",
          "type": "u8"
        }
      ]
    },
    {
      "name": "turboPayout",
      "discriminator": [
        169,
        178,
        138,
        48,
        23,
        240,
        136,
        150
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  117,
                  114,
                  98,
                  111
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "turboTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "turboTicket"
              }
            ]
          }
        },
        {
          "name": "prizeRecord",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "prize_record.mint",
                "account": "prizeRecord"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "user",
          "docs": [
            "rent when the last attempt resolves."
          ],
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "instructions",
          "address": "Sysvar1nstructions1111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "attemptIndex",
          "type": "u8"
        }
      ]
    },
    {
      "name": "turboRefund",
      "discriminator": [
        26,
        133,
        172,
        112,
        86,
        98,
        177,
        174
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "ticket",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  117,
                  114,
                  98,
                  111
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "ticket.user",
                "account": "turboTicket"
              },
              {
                "kind": "account",
                "path": "ticket.nonce",
                "account": "turboTicket"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "user",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "turboRip",
      "discriminator": [
        73,
        43,
        132,
        125,
        75,
        137,
        82,
        225
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "ticket",
          "docs": [
            "The nonce is client-chosen so concurrent rips never contend on the",
            "global `config.rip_nonce`; `claim_pda` still rejects reuse."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  117,
                  114,
                  98,
                  111
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "payer"
              },
              {
                "kind": "arg",
                "path": "ticketNonce"
              }
            ]
          }
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "bucketCommon",
          "docs": [
            "The four tier buckets, forwarded to the callback so it can sample."
          ]
        },
        {
          "name": "bucketRare"
        },
        {
          "name": "bucketEpic"
        },
        {
          "name": "bucketLegendary"
        },
        {
          "name": "hydraProgram",
          "address": "Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea"
        },
        {
          "name": "programIdentity",
          "docs": [
            "Declared explicitly (rather than left to `#[vrf]`, which injects a bare",
            "`bump`) so the constraint costs one `create_program_address` instead of",
            "a full bump search."
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "clientSeed",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "attempts",
          "type": "u8"
        },
        {
          "name": "minDeliverTier",
          "type": "u8"
        },
        {
          "name": "ticketNonce",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "operatorRecord",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "admin"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "updates",
          "type": {
            "vec": {
              "defined": {
                "name": "configUpdate"
              }
            }
          }
        }
      ]
    },
    {
      "name": "updatePrizePrice",
      "discriminator": [
        54,
        129,
        109,
        158,
        94,
        60,
        9,
        75
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "operatorRecord",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "prize_record.mint",
                "account": "prizeRecord"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "referencePrice",
          "type": "u64"
        }
      ]
    },
    {
      "name": "withdrawPrize",
      "discriminator": [
        125,
        86,
        6,
        204,
        176,
        159,
        61,
        119
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "operatorRecord",
          "docs": [
            "Retained for client compatibility; withdrawal authority is determined",
            "exclusively by the config admin and `prize_record.deposited_by`."
          ],
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  111,
                  112,
                  101,
                  114,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "vaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "vaultAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "vaultAuthority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "destinationAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "prizeRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  105,
                  122,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "config"
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ]
          }
        },
        {
          "name": "bucket",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "bucketIndex",
          "type": {
            "option": "u32"
          }
        }
      ]
    },
    {
      "name": "withdrawTreasury",
      "discriminator": [
        40,
        63,
        122,
        158,
        144,
        216,
        83,
        96
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "config"
              }
            ]
          }
        },
        {
          "name": "destination",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "lamports",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "operatorRecord",
      "discriminator": [
        49,
        186,
        37,
        73,
        176,
        228,
        99,
        33
      ]
    },
    {
      "name": "prizeRecord",
      "discriminator": [
        48,
        76,
        188,
        201,
        86,
        35,
        57,
        54
      ]
    },
    {
      "name": "referralProfile",
      "discriminator": [
        13,
        74,
        189,
        176,
        219,
        84,
        162,
        8
      ]
    },
    {
      "name": "ripTicket",
      "discriminator": [
        159,
        22,
        127,
        188,
        223,
        190,
        118,
        156
      ]
    },
    {
      "name": "turboTicket",
      "discriminator": [
        211,
        136,
        205,
        246,
        164,
        252,
        221,
        93
      ]
    }
  ],
  "events": [
    {
      "name": "freeSpinsAwarded",
      "discriminator": [
        205,
        158,
        218,
        29,
        82,
        23,
        184,
        246
      ]
    },
    {
      "name": "prizeBoughtBack",
      "discriminator": [
        35,
        49,
        174,
        9,
        142,
        93,
        181,
        202
      ]
    },
    {
      "name": "prizeDelivered",
      "discriminator": [
        89,
        164,
        100,
        134,
        202,
        76,
        141,
        143
      ]
    },
    {
      "name": "ripRefunded",
      "discriminator": [
        193,
        96,
        156,
        124,
        170,
        52,
        35,
        35
      ]
    },
    {
      "name": "ripRequested",
      "discriminator": [
        154,
        179,
        142,
        50,
        129,
        16,
        222,
        189
      ]
    },
    {
      "name": "turboAttemptBoughtBack",
      "discriminator": [
        33,
        7,
        165,
        202,
        30,
        179,
        65,
        123
      ]
    },
    {
      "name": "turboRipRequested",
      "discriminator": [
        26,
        127,
        86,
        88,
        53,
        241,
        114,
        146
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "paused",
      "msg": "Program is paused"
    },
    {
      "code": 6001,
      "name": "buybackPaused",
      "msg": "Buyback is paused"
    },
    {
      "code": 6002,
      "name": "notOperator",
      "msg": "Caller is neither the admin nor an operator"
    },
    {
      "code": 6003,
      "name": "notAdmin",
      "msg": "Caller is not the admin"
    },
    {
      "code": 6004,
      "name": "invalidTier",
      "msg": "Tier index out of range"
    },
    {
      "code": 6005,
      "name": "invalidOdds",
      "msg": "tier_odds must sum to 10000 bps"
    },
    {
      "code": 6006,
      "name": "bucketFull",
      "msg": "Inventory bucket is full"
    },
    {
      "code": 6007,
      "name": "invalidBucket",
      "msg": "Account is not a valid inventory bucket"
    },
    {
      "code": 6008,
      "name": "poolEmpty",
      "msg": "Prize pool is empty or fully reserved"
    },
    {
      "code": 6009,
      "name": "badTicketStatus",
      "msg": "Ticket is not in the expected state"
    },
    {
      "code": 6010,
      "name": "mintMismatch",
      "msg": "Mint does not match the ticket's selected prize"
    },
    {
      "code": 6011,
      "name": "mintNotInBucket",
      "msg": "Mint is not present in the inventory bucket"
    },
    {
      "code": 6012,
      "name": "notExpired",
      "msg": "Ticket has not yet expired"
    },
    {
      "code": 6013,
      "name": "insufficientTreasury",
      "msg": "Treasury would fall below its reserve"
    },
    {
      "code": 6014,
      "name": "notHydraTriggered",
      "msg": "Delivery must be triggered by Hydra"
    },
    {
      "code": 6015,
      "name": "invalidCrank",
      "msg": "Invalid Hydra crank account"
    },
    {
      "code": 6016,
      "name": "invalidNftMint",
      "msg": "Mint must be a classic NFT or a programmable NFT"
    },
    {
      "code": 6017,
      "name": "buybackDisabled",
      "msg": "Buyback is disabled"
    },
    {
      "code": 6018,
      "name": "alreadyInPool",
      "msg": "Mint is already in the prize pool"
    },
    {
      "code": 6019,
      "name": "notInPool",
      "msg": "Mint is not currently in the prize pool"
    },
    {
      "code": 6020,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6021,
      "name": "invalidReferral",
      "msg": "Invalid referral account"
    },
    {
      "code": 6022,
      "name": "selfReferral",
      "msg": "Cannot refer yourself"
    },
    {
      "code": 6023,
      "name": "missingReferralProfile",
      "msg": "Referral profile is required"
    },
    {
      "code": 6024,
      "name": "invalidScopedAccount",
      "msg": "Account does not belong to this config"
    },
    {
      "code": 6025,
      "name": "accountAlreadyInitialized",
      "msg": "Account is already initialized"
    },
    {
      "code": 6026,
      "name": "tooManyScheduledAccounts",
      "msg": "Too many accounts are required for scheduled delivery"
    },
    {
      "code": 6027,
      "name": "crankNotExhausted",
      "msg": "Crank has not finished its scheduled deliveries"
    },
    {
      "code": 6028,
      "name": "invalidHydraPriorityTip",
      "msg": "Hydra priority tip exceeds the maximum"
    },
    {
      "code": 6029,
      "name": "invalidFreeSpinCount",
      "msg": "Free spin count must be greater than zero"
    },
    {
      "code": 6030,
      "name": "nameTooLong",
      "msg": "Config name exceeds the maximum length"
    },
    {
      "code": 6031,
      "name": "unauthorizedPrizeWithdrawal",
      "msg": "Only the admin or prize depositor may withdraw"
    },
    {
      "code": 6032,
      "name": "buybackWindowExpired",
      "msg": "Buyback window has expired"
    },
    {
      "code": 6033,
      "name": "invalidTurboAttempts",
      "msg": "Turbo attempts must be between 1 and the maximum"
    },
    {
      "code": 6034,
      "name": "invalidAttemptIndex",
      "msg": "Attempt index out of range"
    },
    {
      "code": 6035,
      "name": "badAttemptState",
      "msg": "Attempt is not in the expected state"
    },
    {
      "code": 6036,
      "name": "commonBucketReserved",
      "msg": "Cannot empty the common bucket while rips are in flight"
    }
  ],
  "types": [
    {
      "name": "attemptKind",
      "docs": [
        "How a settled attempt resolves."
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "undecided"
          },
          {
            "name": "deliver"
          },
          {
            "name": "instantBuyback"
          }
        ]
      }
    },
    {
      "name": "config",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "vrfOracleQueue",
            "type": "pubkey"
          },
          {
            "name": "priceLamports",
            "type": "u64"
          },
          {
            "name": "tierOdds",
            "type": {
              "array": [
                "u16",
                4
              ]
            }
          },
          {
            "name": "buybackBps",
            "type": "u16"
          },
          {
            "name": "treasuryReserve",
            "type": "u64"
          },
          {
            "name": "hydraPriorityTip",
            "type": "u64"
          },
          {
            "name": "totalInventory",
            "type": "u64"
          },
          {
            "name": "inFlight",
            "docs": [
              "Pending rips that have reserved one item from `total_inventory`."
            ],
            "type": "u64"
          },
          {
            "name": "pendingRefundLamports",
            "type": "u64"
          },
          {
            "name": "ripNonce",
            "type": "u64"
          },
          {
            "name": "grossRevenueLamports",
            "type": "u64"
          },
          {
            "name": "refundLamports",
            "type": "u64"
          },
          {
            "name": "buybackPayoutLamports",
            "type": "u64"
          },
          {
            "name": "awardedReferenceLamports",
            "type": "u64"
          },
          {
            "name": "recycledReferenceLamports",
            "type": "u64"
          },
          {
            "name": "profitLamports",
            "type": "i128"
          },
          {
            "name": "paused",
            "type": "bool"
          },
          {
            "name": "buybackPaused",
            "type": "bool"
          },
          {
            "name": "configBump",
            "type": "u8"
          },
          {
            "name": "treasuryBump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "bucketBumps",
            "type": {
              "array": [
                "u8",
                4
              ]
            }
          },
          {
            "name": "name",
            "docs": [
              "Display name shown as the pack title in clients."
            ],
            "type": "string"
          },
          {
            "name": "buybackWindowSeconds",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "configUpdate",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "priceLamports",
            "fields": [
              {
                "name": "value",
                "type": "u64"
              }
            ]
          },
          {
            "name": "tierOdds",
            "fields": [
              {
                "name": "value",
                "type": {
                  "array": [
                    "u16",
                    4
                  ]
                }
              }
            ]
          },
          {
            "name": "treasuryReserve",
            "fields": [
              {
                "name": "value",
                "type": "u64"
              }
            ]
          },
          {
            "name": "hydraPriorityTip",
            "fields": [
              {
                "name": "value",
                "type": "u64"
              }
            ]
          },
          {
            "name": "buybackBps",
            "fields": [
              {
                "name": "value",
                "type": "u16"
              }
            ]
          },
          {
            "name": "name",
            "fields": [
              {
                "name": "value",
                "type": "string"
              }
            ]
          },
          {
            "name": "buybackWindowSeconds",
            "fields": [
              {
                "name": "value",
                "type": "i64"
              }
            ]
          }
        ]
      }
    },
    {
      "name": "freeSpinsAwarded",
      "docs": [
        "The admin granted free spins to a user; each redemption later shows up as",
        "a [`RipRequested`] with `paid_lamports: 0`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "count",
            "type": "u64"
          },
          {
            "name": "freeSpinsTotal",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "initializeArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vrfOracleQueue",
            "type": "pubkey"
          },
          {
            "name": "priceLamports",
            "type": "u64"
          },
          {
            "name": "tierOdds",
            "type": {
              "array": [
                "u16",
                4
              ]
            }
          },
          {
            "name": "buybackBps",
            "type": "u16"
          },
          {
            "name": "treasuryReserve",
            "type": "u64"
          },
          {
            "name": "hydraPriorityTip",
            "type": "u64"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "buybackWindowSeconds",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "operatorRecord",
      "docs": [
        "Grants a key the operator tier for one config: it may deposit and withdraw",
        "prizes, grow buckets, update prize reference prices, and update config",
        "parameters. Only the config's admin may create or close records, touch the",
        "treasury, or use incident controls.",
        "",
        "PDA: `[OPERATOR_SEED, config, authority]` — existence is the grant."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "prizeBoughtBack",
      "docs": [
        "A prize came back into the pool at `buyback_bps` of its reference price.",
        "Profit on the buyback is `reference_price - payout_lamports`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "tier",
            "type": "u8"
          },
          {
            "name": "payoutLamports",
            "type": "u64"
          },
          {
            "name": "referencePrice",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "prizeDelivered",
      "docs": [
        "A prize left the pool. Profit on the rip is `paid_lamports - reference_price`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "ticket",
            "type": "pubkey"
          },
          {
            "name": "ticketNonce",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "tier",
            "type": "u8"
          },
          {
            "name": "paidLamports",
            "type": "u64"
          },
          {
            "name": "referencePrice",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "prizeRecord",
      "docs": [
        "Per-mint ledger carrying curated metadata and buyback price."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "depositedBy",
            "type": "pubkey"
          },
          {
            "name": "referencePrice",
            "type": "u64"
          },
          {
            "name": "rarityRank",
            "type": "u32"
          },
          {
            "name": "tier",
            "type": "u8"
          },
          {
            "name": "inPool",
            "docs": [
              "False after delivery so buyback can recycle the same record."
            ],
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "lastDelivered",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "referralProfile",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "docs": [
              "First for efficient RPC memcmp filtering by config."
            ],
            "type": "pubkey"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "referrer",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "referrerProfile",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "ownSpins",
            "type": "u64"
          },
          {
            "name": "referredSpins",
            "type": "u64"
          },
          {
            "name": "ownPoints",
            "type": "u64"
          },
          {
            "name": "referralPoints",
            "type": "u64"
          },
          {
            "name": "freeSpins",
            "docs": [
              "Admin-granted spins redeemable at zero price."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "ripRefunded",
      "docs": [
        "Revenue reversed: an expired ticket was refunded instead of delivered."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "ticket",
            "type": "pubkey"
          },
          {
            "name": "ticketNonce",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "lamports",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "ripRequested",
      "docs": [
        "Gross revenue booked: a user paid for a rip."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "ticket",
            "type": "pubkey"
          },
          {
            "name": "ticketNonce",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "paidLamports",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "ripStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "pending"
          },
          {
            "name": "scheduled"
          }
        ]
      }
    },
    {
      "name": "ripTicket",
      "docs": [
        "One rip. Escrow of intent guaranteeing the user an NFT or a refund."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "paidLamports",
            "type": "u64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "ripStatus"
              }
            }
          },
          {
            "name": "tier",
            "type": "u8"
          },
          {
            "name": "randomness",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "selectedMint",
            "type": "pubkey"
          },
          {
            "name": "crank",
            "docs": [
              "Hydra crank PDA registered by `settle_rip` to deliver the prize."
            ],
            "type": "pubkey"
          },
          {
            "name": "createdSlot",
            "type": "u64"
          },
          {
            "name": "expirySlot",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "turboAttempt",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "docs": [
              "Sampled prize; default until settled."
            ],
            "type": "pubkey"
          },
          {
            "name": "crank",
            "docs": [
              "Hydra crank PDA for this attempt, derived at `turbo_rip` from",
              "`turbo_crank_seed(ticket, index)` and created at settle."
            ],
            "type": "pubkey"
          },
          {
            "name": "tier",
            "type": "u8"
          },
          {
            "name": "kind",
            "type": {
              "defined": {
                "name": "attemptKind"
              }
            }
          },
          {
            "name": "resolved",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "turboAttemptBoughtBack",
      "docs": [
        "A turbo attempt resolved below `min_deliver_tier`: the prize stayed in the",
        "pool and the user was paid its buyback price. Profit on the attempt is",
        "`paid_lamports - payout_lamports`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "ticket",
            "type": "pubkey"
          },
          {
            "name": "ticketNonce",
            "type": "u64"
          },
          {
            "name": "attemptIndex",
            "type": "u8"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "tier",
            "type": "u8"
          },
          {
            "name": "paidLamports",
            "type": "u64"
          },
          {
            "name": "payoutLamports",
            "type": "u64"
          },
          {
            "name": "referencePrice",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "turboRipRequested",
      "docs": [
        "Gross revenue booked: a user paid for a turbo spin of `attempts` attempts."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "config",
            "type": "pubkey"
          },
          {
            "name": "ticket",
            "type": "pubkey"
          },
          {
            "name": "ticketNonce",
            "type": "u64"
          },
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "attempts",
            "type": "u8"
          },
          {
            "name": "minDeliverTier",
            "type": "u8"
          },
          {
            "name": "paidLamports",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "turboStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "pending"
          },
          {
            "name": "scheduled"
          }
        ]
      }
    },
    {
      "name": "turboTicket",
      "docs": [
        "One turbo spin: up to [`MAX_TURBO_ATTEMPTS`] attempts settled from a single",
        "VRF request. Escrow of intent guaranteeing the user, per attempt, an NFT,",
        "an instant-buyback payout, or a refund."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "user",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "pricePerAttempt",
            "docs": [
              "`config.price_lamports` frozen at rip; total paid is",
              "`price_per_attempt * attempts`."
            ],
            "type": "u64"
          },
          {
            "name": "attempts",
            "type": "u8"
          },
          {
            "name": "minDeliverTier",
            "docs": [
              "Attempts resolving below this tier are instantly bought back instead",
              "of delivered. 0 delivers everything."
            ],
            "type": "u8"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "turboStatus"
              }
            }
          },
          {
            "name": "randomness",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "pendingResolutions",
            "docs": [
              "Unresolved attempts; the ticket closes when this reaches zero."
            ],
            "type": "u8"
          },
          {
            "name": "createdSlot",
            "type": "u64"
          },
          {
            "name": "expirySlot",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "results",
            "docs": [
              "Exactly `attempts` entries: the account is sized to the spin at",
              "`turbo_rip` (see [`TurboTicket::space`]) so a small spin never pays",
              "max-attempt rent."
            ],
            "type": {
              "vec": {
                "defined": {
                  "name": "turboAttempt"
                }
              }
            }
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "bucketSeed",
      "type": "bytes",
      "value": "[105, 110, 118]"
    },
    {
      "name": "configSeed",
      "docs": [
        "PDA seeds."
      ],
      "type": "bytes",
      "value": "[99, 111, 110, 102, 105, 103]"
    },
    {
      "name": "operatorSeed",
      "type": "bytes",
      "value": "[111, 112, 101, 114, 97, 116, 111, 114]"
    },
    {
      "name": "prizeSeed",
      "type": "bytes",
      "value": "[112, 114, 105, 122, 101]"
    },
    {
      "name": "referralSeed",
      "type": "bytes",
      "value": "[114, 101, 102, 101, 114, 114, 97, 108]"
    },
    {
      "name": "ticketSeed",
      "type": "bytes",
      "value": "[114, 105, 112]"
    },
    {
      "name": "treasurySeed",
      "type": "bytes",
      "value": "[116, 114, 101, 97, 115, 117, 114, 121]"
    },
    {
      "name": "turboTicketSeed",
      "type": "bytes",
      "value": "[116, 117, 114, 98, 111]"
    },
    {
      "name": "vaultSeed",
      "type": "bytes",
      "value": "[118, 97, 117, 108, 116]"
    }
  ]
};
