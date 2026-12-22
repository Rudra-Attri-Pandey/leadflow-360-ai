// LeadFlow 360 AI — External browser client script (CSP-safe: script-src 'self').
// API key header helper — reads from localStorage (user-provided, never hardcoded).
// Single-tenant key — not a multi-user authentication system.
(function () {
  'use strict';

  function getApiKeyHeaders() {
    const key = localStorage.getItem('lf_api_key') || '';
    return key ? { 'x-api-key': key } : {};
  }

  function showApiError(message) {
    const status = document.getElementById('apiKeyStatus');
    if (status) {
      status.textContent = message;
      status.style.color = 'var(--color-error)';
    } else {
      alert(message);
    }
  }

  async function apiFetch(url, opts) {
    const mergedHeaders = { 'Content-Type': 'application/json', ...getApiKeyHeaders(), ...(opts && opts.headers ? opts.headers : {}) };
    const res = await fetch(url, { ...opts, headers: mergedHeaders });
    if (res.status === 401) { showApiError('Authentication required: please enter a valid API key.'); return null; }
    if (res.status === 503) { showApiError('Authentication not configured on server.'); return null; }
    if (!res.ok) { showApiError(`Server error: HTTP ${res.status}`); return null; }
    return res.json();
  }

  function saveApiKey() {
    const input = document.getElementById('settingApiKey');
    if (!input) return;
    const key = input.value.trim();
    localStorage.setItem('lf_api_key', key);
    const status = document.getElementById('apiKeyStatus');
    if (status) {
      status.style.color = key ? 'var(--color-success)' : 'var(--text-muted)';
      status.textContent = key ? 'API key saved (browser localStorage only).' : 'API key cleared.';
    }
  }

  function clearApiKey() {
    const input = document.getElementById('settingApiKey');
    if (!input) return;
    input.value = '';
    localStorage.removeItem('lf_api_key');
    const status = document.getElementById('apiKeyStatus');
    if (status) {
      status.style.color = 'var(--text-muted)';
      status.textContent = 'API key cleared.';
    }
  }

  function prefillApiKey() {
    const input = document.getElementById('settingApiKey');
    const saved = localStorage.getItem('lf_api_key');
    if (input && saved) {
      input.value = saved;
      const status = document.getElementById('apiKeyStatus');
      if (status) {
        status.style.color = 'var(--color-success)';
        status.textContent = 'API key loaded from browser storage.';
      }
    }
  }

  const STAGES = [
    'Lead Ingestion',
    'SQL (Sales Qualified)',
    'Proposal & Negotiation',
    'Contract Signed',
    'Archived / Lost',
  ];

  let cachedLeads = [];

  // XSS guard: escape user-supplied / AI-generated strings before innerHTML
  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function switchView(viewId, navElem) {
    document.querySelectorAll('.page-view').forEach((v) => v.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));

    const targetView = document.getElementById(viewId);
    if (targetView) targetView.classList.add('active');

    if (!navElem) {
      document.querySelectorAll('.nav-item').forEach((n) => {
        if (n.getAttribute('href') === `#${viewId}`) n.classList.add('active');
      });
    } else {
      navElem.classList.add('active');
    }

    const titles = {
      'landing-view': 'Product Showcase & Landing Page',
      'pipeline-view': 'Sales Pipeline',
      'ingestion-view': 'Lead Ingestion',
      'scoring-view': 'Intent & Scoring Rules',
      'responses-view': 'Response Center',
      'insights-view': 'Call Insights Processor',
      'account-view': 'Customer Profile',
      'settings-view': 'System Settings',
    };
    const titleEl = document.getElementById('view-page-title');
    if (titleEl) titleEl.innerText = titles[viewId] || 'Dashboard';

    if (viewId === 'responses-view') renderResponseCenter();
    if (viewId === 'insights-view') populateInsightsSelect();
  }

  function saveCustomerProfile() {
    const name = document.getElementById('editCustName').value || 'Customer Account Admin';
    const company = document.getElementById('editCustCompany').value || 'Enterprise Client';
    const email = document.getElementById('editCustEmail').value || 'admin@enterprise.com';

    document.getElementById('custDisplayName').innerText = name;
    document.getElementById('topCustomerName').innerText = name;
    document.getElementById('custOrg').innerText = 'Company: ' + company;
    document.getElementById('custEmail').innerText = 'Email: ' + email;

    const initials = name.split(' ').map((n) => n[0]).join('').substring(0, 2).toUpperCase() || 'CU';
    document.getElementById('custAvatar').innerText = initials;

    alert('Customer profile updated successfully!');
  }

  async function fetchLeads() {
    const status = document.getElementById('apiKeyStatus');
    try {
      const res = await fetch('/api/leads', { headers: getApiKeyHeaders() });
      if (res.status === 401) {
        if (status) {
          status.textContent = 'Authentication required: please enter a valid API key.';
          status.style.color = 'var(--color-error)';
        }
        return;
      }
      if (res.status === 503) {
        if (status) {
          status.textContent = 'Authentication not configured on server: set API_KEY environment variable.';
          status.style.color = 'var(--color-error)';
        }
        return;
      }
      if (!res.ok) {
        if (status) {
          status.textContent = `Server error: HTTP ${res.status}`;
          status.style.color = 'var(--color-error)';
        }
        return;
      }
      const data = await res.json();
      if (data.success) {
        cachedLeads = data.leads;
        renderDashboard(data.stats, data.leads);
        if (status) {
          status.textContent = 'Leads loaded.';
          status.style.color = 'var(--color-success)';
        }
      }
    } catch (err) {
      if (status) {
        status.textContent = 'Error fetching leads: ' + err.message;
        status.style.color = 'var(--color-error)';
      }
    }
  }

  function renderDashboard(stats, leads) {
    document.getElementById('statTotalLeads').innerText = stats.totalLeads;
    document.getElementById('statHotLeads').innerText = stats.hotLeads;
    document.getElementById('statPipelineVal').innerText = '₹' + stats.totalPipelineValue.toLocaleString('en-IN');
    document.getElementById('statOverdue').innerText = stats.overdueAlerts;

    STAGES.forEach((stage) => {
      const colId = stage.replace(/[ /()&]/g, '-');
      const cardElem = document.getElementById(`cards-${colId}`);
      const countElem = document.getElementById(`count-${colId}`);
      if (cardElem) cardElem.innerHTML = '';
      if (countElem) countElem.innerText = '0';
    });

    const stageMap = {};
    STAGES.forEach((s) => { stageMap[s] = []; });
    leads.forEach((l) => {
      if (stageMap[l.stage]) stageMap[l.stage].push(l);
      else stageMap['Lead Ingestion'].push(l);
    });

    STAGES.forEach((stage) => {
      const colId = stage.replace(/[ /()&]/g, '-');
      const container = document.getElementById(`cards-${colId}`);
      const countElem = document.getElementById(`count-${colId}`);
      const stageLeads = stageMap[stage] || [];
      if (countElem) countElem.innerText = stageLeads.length;

      if (container) {
        stageLeads.forEach((lead) => {
          const card = document.createElement('div');
          card.className = `lead-card ${lead.score >= 80 ? 'hot-lead' : ''}`;
          const phoneDigits = String(lead.phone_digits ?? lead.phone ?? '').replace(/\D/g, '');
          const waDisabled = phoneDigits ? '' : 'disabled title="Add phone number to enable WhatsApp"';
          card.innerHTML = `
            <div class="lead-card-header">
              <div class="lead-name">${escapeHtml(lead.name)}</div>
              <div class="score-pill">${Number(lead.score)}% Score</div>
            </div>
            <div class="lead-intent">${escapeHtml(lead.intent_summary || lead.raw_text)}</div>
            <div class="lead-meta">
              <span class="budget-tag">₹${Number(lead.budget_val || 0).toLocaleString('en-IN')}</span>
              <span class="channel-tag">${escapeHtml(lead.channel)}</span>
              ${phoneDigits ? `<span class="channel-tag">📞 ${escapeHtml(lead.phone || phoneDigits)}</span>` : ''}
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="whatsapp" data-whatsapp="${escapeHtml(lead.whatsapp_draft)}" data-phone="${escapeHtml(phoneDigits)}" ${waDisabled}>💬 WhatsApp</button>
              <button type="button" class="btn btn-primary btn-sm" data-action="open-transcript" data-lead-id="${Number(lead.id)}">🎙️ Brief</button>
              <select data-action="update-stage" data-lead-id="${Number(lead.id)}" style="padding:4px; font-size:0.75rem;">
                ${STAGES.map((s) => `<option value="${escapeHtml(s)}" ${s === lead.stage ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
              </select>
            </div>
          `;
          container.appendChild(card);
        });
      }
    });
  }

  function renderResponseCenter() {
    const container = document.getElementById('responses-list-container');
    container.innerHTML = '';
    if (!cachedLeads.length) {
      container.innerHTML = '<p style="color:var(--text-muted);">No leads currently in database.</p>';
      return;
    }

    cachedLeads.forEach((l) => {
      const box = document.createElement('div');
      box.className = 'rule-box';
      box.style.marginBottom = '16px';
      const phoneDigits = String(l.phone_digits ?? l.phone ?? '').replace(/\D/g, '');
      const waDisabled = phoneDigits ? '' : 'disabled title="Add phone number to enable WhatsApp"';
      box.innerHTML = `
        <h4>${escapeHtml(l.name)} (${escapeHtml(l.stage)}) — ${Number(l.score)}% Score</h4>
        <p><strong>WhatsApp Draft:</strong> ${escapeHtml(l.whatsapp_draft || 'N/A')}</p>
        ${phoneDigits ? `<p style="font-size:0.8rem; color:var(--text-muted);">📞 ${escapeHtml(l.phone || phoneDigits)}</p>` : '<p style="font-size:0.8rem; color:var(--text-muted);">📞 No phone number on file</p>'}
        <div style="margin-top:8px;">
          <button type="button" class="btn btn-mint btn-sm" data-action="whatsapp" data-whatsapp="${escapeHtml(l.whatsapp_draft)}" data-phone="${escapeHtml(phoneDigits)}" ${waDisabled}>💬 Launch WhatsApp</button>
        </div>
      `;
      container.appendChild(box);
    });
  }

  function populateInsightsSelect() {
    const select = document.getElementById('insightsLeadSelect');
    select.innerHTML = '';
    if (!cachedLeads.length) {
      select.innerHTML = '<option value="">No leads available</option>';
      return;
    }
    cachedLeads.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.id;
      opt.innerText = `${l.name} — ${l.stage}`;
      select.appendChild(opt);
    });
  }

  async function submitPageIngest() {
    const name = document.getElementById('pageLeadName').value;
    const contact = document.getElementById('pageLeadContact').value;
    const phone = document.getElementById('pageLeadPhone').value;
    const raw_text = document.getElementById('pageLeadText').value;
    if (!raw_text) return alert('Please enter requirement text');

    const data = await apiFetch('/api/leads/ingest', {
      method: 'POST',
      body: JSON.stringify({ name, contact, phone, raw_text }),
    });
    if (data && data.success) {
      alert('Lead Ingested & Qualified!');
      fetchLeads();
      switchView('pipeline-view');
    }
  }

  async function submitInsightsTranscript() {
    const leadId = document.getElementById('insightsLeadSelect').value;
    const transcript = document.getElementById('insightsTranscriptText').value;
    if (!transcript) return alert('Please enter transcript text');

    const data = await apiFetch(`/api/leads/${leadId}/transcript`, {
      method: 'POST',
      body: JSON.stringify({ transcript }),
    });
    if (data && data.success) {
      alert('Meeting Insights Processed!');
      fetchLeads();
      switchView('pipeline-view');
    }
  }

  async function updateStage(leadId, newStage) {
    const data = await apiFetch(`/api/leads/${leadId}/stage`, {
      method: 'PUT',
      body: JSON.stringify({ stage: newStage }),
    });
    if (data && data.success) fetchLeads();
  }

  function openIngestModal() { document.getElementById('ingestModal').classList.add('active'); }
  function closeIngestModal() { document.getElementById('ingestModal').classList.remove('active'); }

  async function submitLeadIngest() {
    const name = document.getElementById('leadNameInput').value;
    const contact = document.getElementById('leadContactInput').value;
    const phone = document.getElementById('leadPhoneInput').value;
    const raw_text = document.getElementById('rawTextInput').value;
    if (!raw_text) return alert('Please enter raw text');
    const data = await apiFetch('/api/leads/ingest', {
      method: 'POST',
      body: JSON.stringify({ name, contact, phone, raw_text }),
    });
    if (data && data.success) {
      closeIngestModal();
      document.getElementById('rawTextInput').value = '';
      fetchLeads();
    }
  }

  function openTranscriptModal(leadId) {
    document.getElementById('transcriptLeadId').value = leadId;
    document.getElementById('transcriptModal').classList.add('active');
  }
  function closeTranscriptModal() { document.getElementById('transcriptModal').classList.remove('active'); }

  async function submitTranscript() {
    const leadId = document.getElementById('transcriptLeadId').value;
    const transcript = document.getElementById('transcriptInput').value;
    if (!transcript) return alert('Please enter transcript');
    const data = await apiFetch(`/api/leads/${leadId}/transcript`, {
      method: 'POST',
      body: JSON.stringify({ transcript }),
    });
    if (data && data.success) {
      closeTranscriptModal();
      document.getElementById('transcriptInput').value = '';
      fetchLeads();
    }
  }

  function openWhatsApp(draft, phone) {
    const digits = String(phone ?? '').replace(/\D/g, '');
    const text = encodeURIComponent(draft || 'Proposal details');
    if (digits) {
      window.open(`https://wa.me/${digits}?text=${text}`, '_blank');
    } else {
      window.open(`https://wa.me/?text=${text}`, '_blank');
    }
  }

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action], [data-view]');
      if (!target) return;

      const viewId = target.getAttribute('data-view');
      if (viewId) {
        event.preventDefault();
        switchView(viewId, target.classList.contains('nav-item') ? target : undefined);
        return;
      }

      const action = target.getAttribute('data-action');
      if (!action) return;
      switch (action) {
        case 'dismiss-banner':
          if (target.parentElement) target.parentElement.style.display = 'none';
          break;
        case 'open-ingest':
          openIngestModal();
          break;
        case 'close-ingest':
          closeIngestModal();
          break;
        case 'submit-lead-ingest':
          submitLeadIngest();
          break;
        case 'submit-page-ingest':
          submitPageIngest();
          break;
        case 'open-transcript':
          openTranscriptModal(Number(target.getAttribute('data-lead-id')));
          break;
        case 'close-transcript':
          closeTranscriptModal();
          break;
        case 'submit-transcript':
          submitTranscript();
          break;
        case 'submit-insights-transcript':
          submitInsightsTranscript();
          break;
        case 'save-profile':
          saveCustomerProfile();
          break;
        case 'save-api-key':
          saveApiKey();
          fetchLeads();
          break;
        case 'clear-api-key':
          clearApiKey();
          break;
        case 'copy-install':
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText('npm install leadflow-360-ai').then(() => alert('Copied to clipboard!')).catch(() => {});
          }
          break;
        case 'whatsapp':
          if (!target.disabled) {
            openWhatsApp(target.getAttribute('data-whatsapp') || '', target.getAttribute('data-phone') || '');
          }
          break;
      }
    });

    document.addEventListener('change', (event) => {
      const target = event.target;
      if (!target || !target.getAttribute) return;
      const action = target.getAttribute('data-action');
      if (action === 'save-api-key-only') {
        saveApiKey();
      } else if (action === 'update-stage') {
        updateStage(Number(target.getAttribute('data-lead-id')), target.value);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    prefillApiKey();
    fetchLeads();
  });
})();
