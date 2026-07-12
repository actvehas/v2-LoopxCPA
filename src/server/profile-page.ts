/**
 * Página de formulário de Perfil (persona). Sem campo de referência visual —
 * a referência visual pertence ao Criativo, não ao Perfil (AC5, domain-model §4.1).
 * HTML mínimo servido em localhost; usa a API /api/profiles.
 */
export function profileFormPage(): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>LoopX CPA — Perfil</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 640px; margin: 2rem auto; padding: 0 1rem; }
    label { display: block; margin: .75rem 0 .25rem; font-weight: 600; }
    input, textarea { width: 100%; padding: .5rem; box-sizing: border-box; }
    button { margin-top: 1rem; padding: .6rem 1.2rem; cursor: pointer; }
    #msg { margin-top: 1rem; padding: .6rem; border-radius: 4px; display: none; }
    .ok { background: #e6ffed; } .err { background: #ffe6e6; }
  </style>
</head>
<body>
  <h1>Perfil (persona)</h1>
  <p>Identidade + mundo visual + palavra-chave do CTA. A referência visual é definida no Criativo.</p>
  <form id="f">
    <input type="hidden" name="user_id" value="local-user" />
    <label>Nome *<input name="name" required /></label>
    <label>Idioma<input name="lang" placeholder="pt-BR" /></label>
    <label>Formato<input name="format" /></label>
    <label>Mundo visual<textarea name="visual_world" rows="2"></textarea></label>
    <label>Tipo de mídia<input name="media_type" /></label>
    <label>Estilo de edição<input name="edit_style" /></label>
    <label>Palavra-chave do CTA (padrão)<input name="cta_keyword_default" /></label>
    <button type="submit">Salvar Perfil</button>
  </form>
  <div id="msg"></div>
  <script>
    const f = document.getElementById('f');
    const msg = document.getElementById('msg');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(f).entries());
      const res = await fetch('/api/profiles', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await res.json();
      msg.style.display = 'block';
      if (res.ok) { msg.className = 'ok'; msg.textContent = 'Perfil salvo: ' + body.id; f.reset(); }
      else { msg.className = 'err'; msg.textContent = 'Erro: ' + (body.message || res.status); }
    });
  </script>
</body>
</html>`;
}
