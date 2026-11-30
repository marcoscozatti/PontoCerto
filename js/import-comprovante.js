// =========================================================
// PontoCerto — Importar Comprovante de Registro de Ponto (REP)
// ---------------------------------------------------------
// Lê o PDF "Comprovante de Registro de Ponto do Trabalhador" baixado
// do app de ponto da empresa, mostra uma prévia das marcações e grava
// as escolhidas na tabela `marcacoes` com origem 'rep'.
// Todo o processamento do PDF acontece no navegador.
// =========================================================

const IMPORT_NSR_PREFIX = 'NSR ';
const IMPORT_DUPLICATE_TOLERANCE_MIN = 2; // marcação já existente até 2 min de diferença = mesma batida

// ---------- leitura do PDF (funções puras, testáveis fora do navegador) ----------

const COMPROVANTE_DATETIME_RE = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/;
const COMPROVANTE_NSR_RE = /^NSR:?\s*(\d+)$/i;

// Recebe, para cada página, a lista de itens de texto do pdf.js
// ({ str, transform: [a, b, c, d, x, y] }) e devolve as marcações:
// [{ nsr, data: 'YYYY-MM-DD', horario: 'HH:MM:SS' }], sem repetir NSR, em ordem cronológica.
function parseComprovanteItems(pages) {
  const punches = [];
  const seen = new Set();

  pages.forEach(items => {
    const clean = items
      .map(it => ({ str: (it.str || '').trim(), x: it.transform[4], y: it.transform[5] }))
      .filter(it => it.str !== '');

    const nsrItems = clean
      .map(it => ({ ...it, m: it.str.match(COMPROVANTE_NSR_RE) }))
      .filter(it => it.m);

    clean.forEach(it => {
      const m = it.str.match(COMPROVANTE_DATETIME_RE);
      if (!m) return;
      const [, dd, mm, yyyy, hh, mi, ss] = m;

      // O NSR fica na mesma coluna do comprovante, logo acima da data/hora.
      let best = null;
      nsrItems.forEach(n => {
        const dx = Math.abs(n.x - it.x);
        const dy = n.y - it.y; // y do PDF cresce para cima
        if (dx < 8 && dy > 0 && dy < 25 && (!best || dy < best.dy)) best = { nsr: n.m[1], dy };
      });

      const punch = {
        nsr: best ? best.nsr : null,
        data: `${yyyy}-${mm}-${dd}`,
        horario: `${hh}:${mi}:${ss || '00'}`
      };
      const key = punch.nsr || `${punch.data} ${punch.horario}`;
      if (seen.has(key)) return;
      seen.add(key);
      punches.push(punch);
    });
  });

  punches.sort((a, b) => (a.data + a.horario).localeCompare(b.data + b.horario));
  return punches;
}

function importTimeToMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// Monta as linhas da prévia: marca o que já existe no PontoCerto e sugere entrada/saída.
// `existing` = marcações já gravadas do usuário ({ data, horario, tipo, descricao }).
function buildImportRows(punches, existing) {
  const byDay = {};
  existing.forEach(m => { (byDay[m.data] ||= []).push(m); });

  const rows = punches.map(p => {
    const sameDay = byDay[p.data] || [];
    const byNsr = p.nsr
      ? existing.find(m => (m.descricao || '').includes(IMPORT_NSR_PREFIX + p.nsr))
      : null;
    const pMin = importTimeToMinutes(p.horario);
    const near = sameDay.find(m =>
      Math.abs(importTimeToMinutes(m.horario) - pMin) <= IMPORT_DUPLICATE_TOLERANCE_MIN);
    const match = byNsr || near || null;
    return {
      ...p,
      duplicateOf: match,
      tipo: match ? match.tipo : null,
      selected: !match
    };
  });

  // Sugere o tipo das novas: alterna entrada/saída na ordem do dia, considerando
  // também as marcações que já existem nesse dia.
  const days = [...new Set(rows.map(r => r.data))];
  days.forEach(day => {
    const timeline = [
      ...(byDay[day] || []).map(m => ({ horario: m.horario, tipo: m.tipo, row: null })),
      ...rows.filter(r => r.data === day && !r.duplicateOf).map(r => ({ horario: r.horario, tipo: null, row: r }))
    ].sort((a, b) => a.horario.localeCompare(b.horario));

    timeline.forEach((ev, i) => {
      if (!ev.row) return;
      const prev = timeline[i - 1];
      let tipo;
      if (prev) {
        tipo = prev.tipo === 'entrada' ? 'saida' : 'entrada';
      } else {
        // Primeira do dia: se for a única e já for noite, provavelmente é a saída.
        const isLast = i === timeline.length - 1;
        tipo = isLast && importTimeToMinutes(ev.horario) >= 18 * 60 ? 'saida' : 'entrada';
      }
      ev.tipo = tipo;
      ev.row.tipo = tipo;
    });
  });

  return rows;
}

async function extractComprovantePunches(arrayBuffer) {
  const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
  const pages = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    pages.push(content.items);
  }
  return parseComprovanteItems(pages);
}

// ---------- tela (só no navegador) ----------

let importRows = [];

function resetImportView() {
  importRows = [];
  const input = document.getElementById('import-file-input');
  if (input) input.value = '';
  document.getElementById('import-status').textContent = '';
  document.getElementById('import-preview').classList.add('d-none');
  document.getElementById('import-list').innerHTML = '';
}

function importWeekdayShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()].slice(0, 3);
}

function renderImportPreview() {
  const list = document.getElementById('import-list');
  const novas = importRows.filter(r => !r.duplicateOf).length;
  const existentes = importRows.length - novas;

  document.getElementById('import-summary').textContent =
    `${importRows.length} marcação(ões) no comprovante — ${novas} nova(s), ${existentes} já no PontoCerto.`;

  let html = '';
  let lastDay = null;
  importRows.forEach((r, i) => {
    if (r.data !== lastDay) {
      lastDay = r.data;
      html += `<div class="day-heading"><span>${importWeekdayShort(r.data)}</span><span class="day-date">${formatDateBR(r.data)}</span></div>`;
    }
    const dupNote = r.duplicateOf
      ? `<div class="import-dup small"><i class="bi bi-check2-circle"></i> Já existe: ${r.duplicateOf.tipo === 'saida' ? 'saída' : 'entrada'} às ${r.duplicateOf.horario.slice(0, 5)} (${escapeHTML(r.duplicateOf.origem || '')})</div>`
      : '';
    html += `
      <div class="import-row ${r.duplicateOf ? 'is-dup' : ''}" data-idx="${i}">
        <input type="checkbox" class="form-check-input import-check" ${r.selected ? 'checked' : ''} aria-label="Importar esta marcação">
        <div class="flex-grow-1">
          <div class="d-flex gap-2 flex-wrap">
            <input type="date" class="form-control form-control-sm import-date" value="${r.data}" style="max-width:150px">
            <input type="time" class="form-control form-control-sm import-time" value="${r.horario.slice(0, 5)}" style="max-width:110px">
            <select class="form-select form-select-sm import-tipo" style="max-width:110px">
              <option value="entrada" ${r.tipo === 'entrada' ? 'selected' : ''}>Entrada</option>
              <option value="saida" ${r.tipo === 'saida' ? 'selected' : ''}>Saída</option>
            </select>
          </div>
          <div class="small text-secondary mt-1">${r.nsr ? 'NSR ' + r.nsr : 'Sem NSR'}</div>
          ${dupNote}
        </div>
      </div>`;
  });
  list.innerHTML = html;

  list.querySelectorAll('.import-row').forEach(rowEl => {
    const r = importRows[Number(rowEl.dataset.idx)];
    rowEl.querySelector('.import-check').addEventListener('change', e => { r.selected = e.target.checked; updateImportButton(); });
    rowEl.querySelector('.import-date').addEventListener('change', e => { r.data = e.target.value; });
    rowEl.querySelector('.import-time').addEventListener('change', e => { r.horario = (e.target.value || '00:00') + ':00'; });
    rowEl.querySelector('.import-tipo').addEventListener('change', e => { r.tipo = e.target.value; });
  });

  document.getElementById('import-preview').classList.remove('d-none');
  updateImportButton();
}

function updateImportButton() {
  const n = importRows.filter(r => r.selected).length;
  const btn = document.getElementById('import-save-btn');
  btn.disabled = n === 0;
  btn.innerHTML = `<i class="bi bi-cloud-upload"></i> Importar ${n} marcação(ões)`;
}

document.getElementById('import-process-btn').addEventListener('click', async () => {
  const input = document.getElementById('import-file-input');
  const status = document.getElementById('import-status');
  if (!currentUser) { showToast('Você precisa estar logado.', 'error'); return; }
  if (!input.files.length) { showToast('Selecione o PDF do comprovante primeiro.', 'error'); return; }

  status.textContent = 'Lendo o comprovante...';
  try {
    const buffer = await input.files[0].arrayBuffer();
    const punches = await extractComprovantePunches(buffer);
    if (punches.length === 0) {
      status.textContent = '';
      showToast('Nenhuma marcação encontrada. Confira se é o Comprovante de Registro de Ponto.', 'error');
      return;
    }
    await loadMarcacoes();
    importRows = buildImportRows(punches, allMarcacoes);
    status.textContent = 'Confira as marcações abaixo antes de importar. Ajuste data, horário ou tipo se precisar.';
    renderImportPreview();
  } catch (err) {
    console.error(err);
    status.textContent = '';
    showToast('Não foi possível ler esse PDF.', 'error');
  }
});

document.getElementById('import-select-new-btn').addEventListener('click', () => {
  importRows.forEach(r => { r.selected = !r.duplicateOf; });
  renderImportPreview();
});

document.getElementById('import-save-btn').addEventListener('click', async () => {
  const chosen = importRows.filter(r => r.selected);
  if (chosen.length === 0) return;
  if (chosen.some(r => !r.data || !r.horario || !r.tipo)) {
    showToast('Preencha data, horário e tipo de todas as marcações selecionadas.', 'error');
    return;
  }

  const payload = chosen.map(r => ({
    user_id: currentUser.id,
    data: r.data,
    horario: r.horario,
    tipo: r.tipo,
    categoria: null,
    descricao: r.nsr ? `Comprovante REP – ${IMPORT_NSR_PREFIX}${r.nsr}` : 'Comprovante REP',
    origem: 'rep'
  }));

  const btn = document.getElementById('import-save-btn');
  btn.disabled = true;
  const { error } = await supabaseClient.from('marcacoes').insert(payload);
  btn.disabled = false;
  if (error) { showToast('Erro ao importar: ' + error.message, 'error'); return; }

  showToast(`${payload.length} marcação(ões) importada(s)!`, 'success');
  await loadMarcacoes();
  resetImportView();
  navigate('history');
});

if (typeof module !== 'undefined') {
  module.exports = { parseComprovanteItems, buildImportRows };
}
