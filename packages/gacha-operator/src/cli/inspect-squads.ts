import * as multisig from "@sqds/multisig";
import { Connection, PublicKey } from "@solana/web3.js";
import { NFT_GACHA_PROGRAM_ID } from "../constants.js";

const multisigPda = new PublicKey(
  process.argv[2] ?? "F4qwKVz3ysvkE85B1YdQmg5JBtLnqUKsEbFHoGtP7X9n"
);
const rpc =
  process.env.GACHA_RPC?.trim() ?? "https://rpc.magicblock.app/mainnet-jungle";
const setupKey = "A9G3fqAknzY6HmWZ1HxYUmFhaUSy4hd64N31kwEoQCEh";

async function main(): Promise<void> {
  const connection = new Connection(rpc, "confirmed");
  const [vaultPda] = multisig.getVaultPda({ multisigPda, index: 0 });
  const nonce = Buffer.alloc(8);
  nonce.writeBigUInt64LE(0n);
  const [configPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("config"), vaultPda.toBuffer(), nonce],
    NFT_GACHA_PROGRAM_ID
  );

  const ms = await multisig.accounts.Multisig.fromAccountAddress(
    connection,
    multisigPda
  );
  const vaultBal = await connection.getBalance(vaultPda);
  let configExists = false;
  try {
    const info = await connection.getAccountInfo(configPda);
    configExists = info !== null;
  } catch {
    configExists = false;
  }

  console.log(
    JSON.stringify(
      {
        multisigPda: multisigPda.toBase58(),
        vaultPda: vaultPda.toBase58(),
        gachaConfigPda: configPda.toBase58(),
        gachaConfigExists: configExists,
        threshold: ms.threshold,
        transactionIndex: ms.transactionIndex.toString(),
        staleTransactionIndex: ms.staleTransactionIndex.toString(),
        memberCount: ms.members.length,
        members: ms.members.map((m) => ({
          key: m.key.toBase58(),
          isSetupKey: m.key.toBase58() === setupKey,
        })),
        vaultBalanceSol: vaultBal / 1e9,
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
