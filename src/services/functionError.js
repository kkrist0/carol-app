/** Il corpo JSON di un errore di `supabase.functions.invoke`: il messaggio generico non dice nulla. */
export async function errorBody(error) {
  try {
    return await error.context.clone().json();
  } catch {
    return null;
  }
}
