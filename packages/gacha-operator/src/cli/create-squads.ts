/**
 * Create a Squads v4 1-of-1 multisig for gacha tenant admin.
 * The vault PDA becomes gacha `config.admin` (not the multisig PDA).
 *
 * Usage:
 *   GACHA_SQUADS_KEYPAIR=.local/beyoracle-squads-setup.json \
 *     pnpm --filter @beyoracle/gacha-operator create-squads
 */
import fs from "node:fs";
import path from "node:path";
import * as multisig from "@sqds/multisig";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  clusterApiUrl,
} from "@solana/web3.js";

const { Permissions } = multisig.types;

function resolveKeypairPath(): string {
  const fromEnv = process.env.GACHA_SQUADS_KEYPAIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);

  const candidates = [
    path.resolve(process.cwd(), ".local/beyoracle-squads-setup.json"),
    path.resolve(process.cwd(), "../../.local/beyoracle-squads-setup.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0]!;
}

function loadKeypair(filePath: string): Keypair {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

async function main(): Promise<void> {
  const keypairPath = resolveKeypairPath();
  const rpc =
    process.env.GACHA_RPC?.trim() ??
    process.env.SOLANA_RPC_URL?.trim() ??
    clusterApiUrl("mainnet-beta");

  const member = loadKeypair(keypairPath);
  const connection = new Connection(rpc, "confirmed");

  const balance = await connection.getBalance(member.publicKey);
  if (balance < 0.01 * LAMPORTS_PER_SOL) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          error: "insufficient_balance",
          member: member.publicKey.toBase58(),
          balanceLamports: balance,
          needAtLeastLamports: Math.floor(0.01 * LAMPORTS_PER_SOL),
          rpc,
        },
        null,
        2
      )
    );
    process.exit(1);
  }

  const createKey = Keypair.generate();
  const [multisigPda] = multisig.getMultisigPda({ createKey: createKey.publicKey });
  const [vaultPda] = multisig.getVaultPda({ multisigPda, index: 0 });
  const [programConfigPda] = multisig.getProgramConfigPda({});
  const programConfig = await multisig.accounts.ProgramConfig.fromAccountAddress(
    connection,
    programConfigPda
  );

  const signature = await multisig.rpc.multisigCreateV2({
    connection,
    createKey,
    creator: member,
    multisigPda,
    configAuthority: null,
    timeLock: 0,
    members: [{ key: member.publicKey, permissions: Permissions.all() }],
    threshold: 1,
    treasury: programConfig.treasury,
    rentCollector: null,
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        signature,
        rpc,
        member: member.publicKey.toBase58(),
        multisigPda: multisigPda.toBase58(),
        vaultPda: vaultPda.toBase58(),
        createKey: createKey.publicKey.toBase58(),
        threshold: 1,
        next: {
          gachaAdmin: vaultPda.toBase58(),
          env: {
            NEXT_PUBLIC_GACHA_OPERATOR_PUBLICKEY: vaultPda.toBase58(),
            NEXT_PUBLIC_GACHA_NONCE: "0",
          },
          note:
            "Use vaultPda (not multisigPda) as gacha admin / initialize_config creator.",
        },
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
