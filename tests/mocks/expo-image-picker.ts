export const picked = { result: { canceled: false, assets: [{ uri: 'file:///qr.png' }] } as { canceled: boolean; assets: { uri: string }[] | null } };
export async function launchImageLibraryAsync() {
  return picked.result;
}
