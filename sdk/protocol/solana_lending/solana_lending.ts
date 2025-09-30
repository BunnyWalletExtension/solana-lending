/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/solana_lending.json`.
 */
export type SolanaLending = {
  "address": "2SA95A2LaKELTXoBTgsLc3cEcQ2ugfVwnTVhZmX7t4vL",
  "metadata": {
    "name": "solanaLending",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "addJupiterAllowedToken",
      "discriminator": [
        80,
        112,
        60,
        192,
        20,
        198,
        192,
        98
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "allowedToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  74,
                  85,
                  80,
                  73,
                  84,
                  69,
                  82,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint",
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
      "name": "addSaveAllowedToken",
      "discriminator": [
        154,
        152,
        158,
        45,
        91,
        130,
        141,
        88
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "allowedToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  65,
                  86,
                  69,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint",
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
      "name": "addWasabiAllowedToken",
      "discriminator": [
        95,
        169,
        74,
        202,
        135,
        118,
        198,
        129
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "allowedToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  87,
                  65,
                  83,
                  65,
                  66,
                  73,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint",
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
      "name": "configure",
      "discriminator": [
        245,
        7,
        108,
        117,
        95,
        196,
        54,
        217
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        }
      ],
      "args": [
        {
          "name": "field",
          "type": {
            "defined": {
              "name": "configureField"
            }
          }
        }
      ]
    },
    {
      "name": "depositToJupiter",
      "discriminator": [
        52,
        229,
        90,
        101,
        129,
        24,
        207,
        242
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "bankSmartWalletFtokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "ftokenMint"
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
          "name": "allowedToken",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  74,
                  85,
                  80,
                  73,
                  84,
                  69,
                  82,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "positionInfo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  80,
                  79,
                  83,
                  73,
                  84,
                  73,
                  79,
                  78,
                  95,
                  73,
                  78,
                  70,
                  79
                ]
              },
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "lendingAdmin",
          "writable": true
        },
        {
          "name": "lending",
          "writable": true
        },
        {
          "name": "supplyTokenReservesLiquidity",
          "writable": true
        },
        {
          "name": "lendingSupplyPositionOnLiquidity",
          "writable": true
        },
        {
          "name": "rateModel",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "liquidity",
          "writable": true
        },
        {
          "name": "liquidityProgram",
          "writable": true
        },
        {
          "name": "rewardsRateModel",
          "writable": true
        },
        {
          "name": "jupiterLendingProgram"
        },
        {
          "name": "user"
        },
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "ftokenMint",
          "writable": true
        },
        {
          "name": "tokenMint"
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
          "name": "depositAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "depositToSave",
      "discriminator": [
        175,
        89,
        185,
        21,
        245,
        90,
        70,
        184
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "bankSmartWalletCtokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "ctokenMint"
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
          "name": "allowedToken",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  65,
                  86,
                  69,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "positionInfo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  80,
                  79,
                  83,
                  73,
                  84,
                  73,
                  79,
                  78,
                  95,
                  73,
                  78,
                  70,
                  79
                ]
              },
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "reserveAccount",
          "writable": true
        },
        {
          "name": "saveVaultTokenAta",
          "writable": true
        },
        {
          "name": "lendingMarketAccount",
          "writable": true
        },
        {
          "name": "derivedLendingMarketAuthority",
          "writable": true
        },
        {
          "name": "saveLendingProgram"
        },
        {
          "name": "user"
        },
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "ctokenMint",
          "writable": true
        },
        {
          "name": "tokenMint"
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
          "name": "depositAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "depositToSmartWallet",
      "discriminator": [
        99,
        208,
        79,
        207,
        229,
        18,
        254,
        9
      ],
      "accounts": [
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "userTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "user"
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
                "path": "tokenMint"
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
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint"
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
      "name": "depositToWasabi",
      "discriminator": [
        11,
        255,
        150,
        153,
        234,
        165,
        79,
        161
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "bankSmartWalletStokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "stokenMint"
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
          "name": "allowedToken",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  87,
                  65,
                  83,
                  65,
                  66,
                  73,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "positionInfo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  80,
                  79,
                  83,
                  73,
                  84,
                  73,
                  79,
                  78,
                  95,
                  73,
                  78,
                  70,
                  79
                ]
              },
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "lpVault",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "globalSettings",
          "writable": true
        },
        {
          "name": "eventAuthority",
          "writable": true
        },
        {
          "name": "wasabiLendingProgram"
        },
        {
          "name": "user"
        },
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "stokenMint",
          "writable": true
        },
        {
          "name": "tokenMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "token2022Program",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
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
          "name": "depositAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "executeInstruction",
      "discriminator": [
        48,
        18,
        40,
        40,
        75,
        74,
        147,
        110
      ],
      "accounts": [
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "user",
          "writable": true,
          "signer": true
        }
      ],
      "args": [
        {
          "name": "programId",
          "type": "pubkey"
        },
        {
          "name": "account",
          "type": {
            "vec": {
              "defined": {
                "name": "instructionAccountMeta"
              }
            }
          }
        },
        {
          "name": "data",
          "type": "bytes"
        }
      ]
    },
    {
      "name": "initSmartWallet",
      "discriminator": [
        229,
        38,
        158,
        24,
        6,
        73,
        94,
        101
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "feeWallet"
        },
        {
          "name": "feeWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "feeWallet"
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
                "path": "tokenMint"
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
          "name": "userTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "user"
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
                "path": "tokenMint"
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
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "initialize",
      "discriminator": [
        175,
        175,
        109,
        31,
        13,
        152,
        155,
        237
      ],
      "accounts": [
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "botServer",
          "type": "pubkey"
        },
        {
          "name": "feeWallet",
          "type": "pubkey"
        },
        {
          "name": "feeTokenMint",
          "type": "pubkey"
        },
        {
          "name": "feeAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "lockJupiterAllowedToken",
      "discriminator": [
        66,
        141,
        190,
        139,
        31,
        2,
        202,
        64
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "allowedToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  74,
                  85,
                  80,
                  73,
                  84,
                  69,
                  82,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "isLock",
          "type": "bool"
        }
      ]
    },
    {
      "name": "lockSaveAllowedToken",
      "discriminator": [
        100,
        129,
        0,
        92,
        217,
        180,
        253,
        237
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "allowedToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  65,
                  86,
                  69,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "isLock",
          "type": "bool"
        }
      ]
    },
    {
      "name": "lockWasabiAllowedToken",
      "discriminator": [
        103,
        208,
        138,
        12,
        17,
        79,
        133,
        169
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "allowedToken",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  87,
                  65,
                  83,
                  65,
                  66,
                  73,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "tokenMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "isLock",
          "type": "bool"
        }
      ]
    },
    {
      "name": "requestSwitchAgent",
      "discriminator": [
        11,
        199,
        220,
        56,
        59,
        198,
        181,
        110
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "user",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "switchAgent",
      "discriminator": [
        227,
        217,
        169,
        34,
        47,
        137,
        61,
        208
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "user"
        },
        {
          "name": "bot",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "updateJupiterFeeConfig",
      "discriminator": [
        146,
        29,
        32,
        130,
        227,
        63,
        168,
        211
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "feeConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  74,
                  85,
                  80,
                  73,
                  84,
                  69,
                  82,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  70,
                  69,
                  69,
                  95,
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "simpleEarnPerformanceFeePercent",
          "type": "u64"
        },
        {
          "name": "proEarnPerformanceFeePercent",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateSaveFeeConfig",
      "discriminator": [
        75,
        21,
        164,
        73,
        168,
        206,
        234,
        215
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "feeConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  65,
                  86,
                  69,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  70,
                  69,
                  69,
                  95,
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "simpleEarnPerformanceFeePercent",
          "type": "u64"
        },
        {
          "name": "proEarnPerformanceFeePercent",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateWasabiFeeConfig",
      "discriminator": [
        99,
        47,
        221,
        207,
        194,
        185,
        144,
        95
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "feeConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  87,
                  65,
                  83,
                  65,
                  66,
                  73,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  70,
                  69,
                  69,
                  95,
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "simpleEarnPerformanceFeePercent",
          "type": "u64"
        },
        {
          "name": "proEarnPerformanceFeePercent",
          "type": "u64"
        }
      ]
    },
    {
      "name": "withdrawFromJupiter",
      "discriminator": [
        187,
        30,
        204,
        57,
        201,
        62,
        109,
        134
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "bankSmartWalletFtokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "ftokenMint"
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
          "name": "feeConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  74,
                  85,
                  80,
                  73,
                  84,
                  69,
                  82,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  70,
                  69,
                  69,
                  95,
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "feeWallet"
        },
        {
          "name": "feeWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "feeWallet"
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
                "path": "tokenMint"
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
          "name": "allowedToken",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  74,
                  85,
                  80,
                  73,
                  84,
                  69,
                  82,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "positionInfo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  80,
                  79,
                  83,
                  73,
                  84,
                  73,
                  79,
                  78,
                  95,
                  73,
                  78,
                  70,
                  79
                ]
              },
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "lendingAdmin",
          "writable": true
        },
        {
          "name": "lending",
          "writable": true
        },
        {
          "name": "supplyTokenReservesLiquidity",
          "writable": true
        },
        {
          "name": "lendingSupplyPositionOnLiquidity",
          "writable": true
        },
        {
          "name": "rateModel",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "claimAccount",
          "writable": true
        },
        {
          "name": "liquidity",
          "writable": true
        },
        {
          "name": "liquidityProgram",
          "writable": true
        },
        {
          "name": "rewardsRateModel",
          "writable": true
        },
        {
          "name": "jupiterLendingProgram"
        },
        {
          "name": "user"
        },
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "ftokenMint",
          "writable": true
        },
        {
          "name": "tokenMint"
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
          "name": "withdrawAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "withdrawFromSave",
      "discriminator": [
        212,
        152,
        43,
        109,
        155,
        131,
        24,
        131
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "bankSmartWalletCtokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "ctokenMint"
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
          "name": "feeConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  65,
                  86,
                  69,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  70,
                  69,
                  69,
                  95,
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "feeWallet"
        },
        {
          "name": "feeWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "feeWallet"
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
                "path": "tokenMint"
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
          "name": "allowedToken",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  65,
                  86,
                  69,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "positionInfo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  80,
                  79,
                  83,
                  73,
                  84,
                  73,
                  79,
                  78,
                  95,
                  73,
                  78,
                  70,
                  79
                ]
              },
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "reserveAccount",
          "writable": true
        },
        {
          "name": "saveLendingProgram"
        },
        {
          "name": "saveVaultTokenAta",
          "writable": true
        },
        {
          "name": "lendingMarketAccount",
          "writable": true
        },
        {
          "name": "derivedLendingMarketAuthority",
          "writable": true
        },
        {
          "name": "user"
        },
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "ctokenMint",
          "writable": true
        },
        {
          "name": "tokenMint"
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
          "name": "withdrawAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "withdrawFromWasabi",
      "discriminator": [
        51,
        170,
        60,
        131,
        88,
        48,
        160,
        220
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "smartWallet",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWallet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  66,
                  65,
                  78,
                  75,
                  95,
                  83,
                  77,
                  65,
                  82,
                  84,
                  95,
                  87,
                  65,
                  76,
                  76,
                  69,
                  84
                ]
              },
              {
                "kind": "account",
                "path": "user"
              }
            ]
          }
        },
        {
          "name": "bankSmartWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "tokenMint"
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
          "name": "bankSmartWalletStokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "bankSmartWallet"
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
                "path": "stokenMint"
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
          "name": "feeConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  87,
                  65,
                  83,
                  65,
                  66,
                  73,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  70,
                  69,
                  69,
                  95,
                  67,
                  79,
                  78,
                  70,
                  73,
                  71
                ]
              }
            ]
          }
        },
        {
          "name": "feeWallet"
        },
        {
          "name": "feeWalletTokenAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "feeWallet"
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
                "path": "tokenMint"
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
          "name": "allowedToken",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  87,
                  65,
                  83,
                  65,
                  66,
                  73,
                  95,
                  76,
                  69,
                  78,
                  68
                ]
              },
              {
                "kind": "const",
                "value": [
                  65,
                  76,
                  76,
                  79,
                  87,
                  69,
                  68,
                  95,
                  84,
                  79,
                  75,
                  69,
                  78
                ]
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "positionInfo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  80,
                  79,
                  83,
                  73,
                  84,
                  73,
                  79,
                  78,
                  95,
                  73,
                  78,
                  70,
                  79
                ]
              },
              {
                "kind": "account",
                "path": "user"
              },
              {
                "kind": "account",
                "path": "tokenMint"
              }
            ]
          }
        },
        {
          "name": "lpVault",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "globalSettings",
          "writable": true
        },
        {
          "name": "eventAuthority",
          "writable": true
        },
        {
          "name": "wasabiLendingProgram"
        },
        {
          "name": "user"
        },
        {
          "name": "agent",
          "writable": true,
          "signer": true
        },
        {
          "name": "stokenMint",
          "writable": true
        },
        {
          "name": "tokenMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "token2022Program",
          "address": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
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
          "name": "withdrawAmount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "allowedToken",
      "discriminator": [
        248,
        231,
        202,
        176,
        102,
        84,
        97,
        187
      ]
    },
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
      "name": "jupiterFeeConfig",
      "discriminator": [
        51,
        218,
        103,
        85,
        121,
        187,
        48,
        166
      ]
    },
    {
      "name": "positionInfo",
      "discriminator": [
        78,
        184,
        87,
        177,
        69,
        87,
        87,
        153
      ]
    },
    {
      "name": "saveFeeConfig",
      "discriminator": [
        68,
        215,
        19,
        128,
        148,
        161,
        219,
        141
      ]
    },
    {
      "name": "smartWallet",
      "discriminator": [
        67,
        59,
        220,
        179,
        41,
        10,
        60,
        177
      ]
    },
    {
      "name": "wasabiFeeConfig",
      "discriminator": [
        80,
        148,
        228,
        107,
        216,
        75,
        175,
        143
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "unauthorized",
      "msg": "You are not authorized to perform this action."
    },
    {
      "code": 6001,
      "name": "unauthorizedAgent",
      "msg": "You are not the authorized agent of this smart wallet."
    },
    {
      "code": 6002,
      "name": "invalidState",
      "msg": "The smart wallet is in an invalid state for this operation."
    },
    {
      "code": 6003,
      "name": "tokenAlreadyLocked",
      "msg": "The specified token is already locked."
    },
    {
      "code": 6004,
      "name": "unAllowedToken",
      "msg": "The provided token is not allowed."
    },
    {
      "code": 6005,
      "name": "smartWalletCreationFailed",
      "msg": "Failed to create smart wallet."
    },
    {
      "code": 6006,
      "name": "invalidInstruction",
      "msg": "The provided instruction is invalid."
    },
    {
      "code": 6007,
      "name": "invalidProgram",
      "msg": "Invalid Program."
    },
    {
      "code": 6008,
      "name": "overflow",
      "msg": "Overflow!"
    },
    {
      "code": 6009,
      "name": "failedToGetBalance",
      "msg": "Failed to get token balance."
    },
    {
      "code": 6010,
      "name": "tokenAlreadyDepositToAnotherProtocol",
      "msg": "The token has already been deposited to another protocol."
    },
    {
      "code": 6011,
      "name": "insufficientWithdrawAmount",
      "msg": "Withdraw failed: received less than requested."
    },
    {
      "code": 6012,
      "name": "cpiToJupiterLendingProgramFailed",
      "msg": "CPI call to Jupiter Lending Program failed."
    },
    {
      "code": 6013,
      "name": "cpiToSaveLendingProgramFailed",
      "msg": "CPI call to Save Lending Program failed."
    },
    {
      "code": 6014,
      "name": "cpiToWasabiLendingProgramFailed",
      "msg": "CPI call to Wasabi Lending Program failed."
    }
  ],
  "types": [
    {
      "name": "allowedToken",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "tokenMint",
            "type": "pubkey"
          },
          {
            "name": "isLocked",
            "type": "bool"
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
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "botServer",
            "type": "pubkey"
          },
          {
            "name": "feeWallet",
            "type": "pubkey"
          },
          {
            "name": "feeTokenMint",
            "type": "pubkey"
          },
          {
            "name": "feeAmount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "configureField",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "botServer",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "feeWallet",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "feeTokenMint",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "feeAmount",
            "type": {
              "option": "u64"
            }
          }
        ]
      }
    },
    {
      "name": "instructionAccountMeta",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pubkey",
            "type": "pubkey"
          },
          {
            "name": "isSigner",
            "type": "bool"
          },
          {
            "name": "isWritable",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "jupiterFeeConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "simpleEarnPerformanceFeePercent",
            "type": "u64"
          },
          {
            "name": "proEarnPerformanceFeePercent",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "positionInfo",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "protocol",
            "type": "pubkey"
          },
          {
            "name": "totalDeposited",
            "type": "u64"
          },
          {
            "name": "performanceFeePaid",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "saveFeeConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "simpleEarnPerformanceFeePercent",
            "type": "u64"
          },
          {
            "name": "proEarnPerformanceFeePercent",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "smartWallet",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "pendingSwitchAgent",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "wasabiFeeConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "simpleEarnPerformanceFeePercent",
            "type": "u64"
          },
          {
            "name": "proEarnPerformanceFeePercent",
            "type": "u64"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "configSeed",
      "type": "bytes",
      "value": "[67, 79, 78, 70, 73, 71]"
    }
  ]
};
