'use strict';
// Cadastro de ADM pelo link de convite gerado pelo dono do painel.
const $ = id => document.getElementById(id);
const convite = new URLSearchParams(location.search).get('convite') || '';
const ACESSO = acesso => acesso === 'novo' ? 'Você vai ganhar um número de WhatsApp só seu: depois do cadastro, conecte o seu WhatsApp pelo QR code na aba Início.'
  : acesso === '*' ? 'Você vai gerenciar todos os números do bot.' : 'Você vai gerenciar os números liberados pelo dono do painel.';
async function verificar() {
  if (!convite) { $('cad-info').textContent = ''; $('cad-erro').textContent = 'Link sem convite. Peça o link de cadastro ao dono do painel.'; return; }
  try {
    const res = await fetch('/api/cadastro?convite=' + encodeURIComponent(convite), {credentials: 'same-origin'});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Convite inválido.');
    $('cad-info').textContent = `✅ Convite válido até ${new Date(data.expires).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'})}. ${ACESSO(data.acesso)}`;
    if (data.nome) $('cad-nome').value = data.nome;
    $('cad-campos').classList.remove('hidden');
  } catch (e) { $('cad-info').textContent = ''; $('cad-erro').textContent = e.message; }
}
$('cad-form').addEventListener('submit', async e => {
  e.preventDefault();
  $('cad-erro').textContent = '';
  if ($('cad-senha').value !== $('cad-senha2').value) { $('cad-erro').textContent = 'As senhas não são iguais.'; return; }
  const btn = e.submitter; if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/cadastro', {method: 'POST', credentials: 'same-origin', headers: {'X-Painel': '1', 'Content-Type': 'application/json'},
      body: JSON.stringify({convite, nome: $('cad-nome').value, usuario: $('cad-usuario').value, senha: $('cad-senha').value})});
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || `Erro ${res.status}`);
    $('cad-info').textContent = `🎉 Pronto, ${data.nome}! Abrindo o painel…`;
    $('cad-campos').classList.add('hidden');
    setTimeout(() => location.replace('/'), 1200);
  } catch (err) { $('cad-erro').textContent = err.message; }
  finally { if (btn) btn.disabled = false; }
});
$('cad-usuario').addEventListener('input', e => { e.target.value = e.target.value.toLowerCase().replace(/\s+/g, ''); });
verificar();
