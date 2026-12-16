const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const env = fs.readFileSync('.env', 'utf8');
let url = '', key = '';
env.split('\n').forEach(line => {
  if (line.startsWith('VITE_SUPABASE_URL=')) url = line.split('=')[1].trim();
  if (line.startsWith('VITE_SUPABASE_ANON_KEY=')) key = line.split('=')[1].trim();
});

const supabase = createClient(url, key);
const ARARANGUA_UNIT_ID = '550e8400-e29b-41d4-a716-446655440011';

const dir = path.join(__dirname, '..', 'finaceiro-funcionarios');

const profConfig = {
  'Bianca Setembro Araranguá.xlsx': {
    id: '8cfd969c-9582-4932-a489-23f0eea4d466',
    name: 'Dra. Bianca',
    contractType: 'pj',
    baseSalary: 0,
    services: [
      { serviceName: 'Fisioterapia', commissionType: 'percentage', commissionValue: 55 }
    ]
  },
  'Camila Setembro Ararangua.xlsx': {
    id: '550e8400-e29b-41d4-a716-446655440030',
    name: 'Dra. Camila',
    contractType: 'pj',
    baseSalary: 0,
    services: [
      { serviceName: 'Fisioterapia', commissionType: 'percentage', commissionValue: 50 },
      { serviceName: 'Pilates', commissionType: 'percentage', commissionValue: 50 },
      { serviceName: 'Massagem / Liberação', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'Douglas setembro Araranguá.xlsx': {
    id: '550e8400-e29b-41d4-a716-446655440025',
    name: 'Douglas',
    contractType: 'pj',
    baseSalary: 0,
    services: [
      { serviceName: 'Natação', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Avaliação', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'Gabriel Setembro Araranguá.xlsx': {
    id: '550e8400-e29b-41d4-a716-446655440034',
    name: 'Dr. Gabriel',
    contractType: 'clt',
    baseSalary: 0,
    services: [
      { serviceName: 'Pilates', commissionType: 'percentage', commissionValue: 50 },
      { serviceName: 'Fisioterapia', commissionType: 'percentage', commissionValue: 55 },
      { serviceName: 'Liberação', commissionType: 'percentage', commissionValue: 55 },
      { serviceName: 'Hidroginástica', commissionType: 'percentage', commissionValue: 50 },
      { serviceName: 'Domicílio', commissionType: 'percentage', commissionValue: 100 }
    ]
  },
  'Giovanni Setembro Araranguá.xlsx': {
    id: '550e8400-e29b-41d4-a716-446655440032',
    name: 'Dr. Giovanni',
    contractType: 'clt',
    baseSalary: 0,
    services: [
      { serviceName: 'Fisioterapia', commissionType: 'percentage', commissionValue: 55 },
      { serviceName: 'Hidroterapia', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'Graziele Setembro Ararangua.xlsx': {
    id: 'a650cbd0-4586-4dbe-97cd-986805f39b3f',
    name: 'Graziele Felisberto',
    contractType: 'clt',
    baseSalary: 459.44,
    services: [
      { serviceName: 'Natação', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Avaliação', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'Jeniffer Setembro Araranguá.xlsx': {
    id: '550e8400-e29b-41d4-a716-446655440028',
    name: 'Dra. Jeniffer',
    contractType: 'pj',
    baseSalary: 0,
    services: [
      { serviceName: 'Fisioterapia Especial', commissionType: 'percentage', commissionValue: 65 },
      { serviceName: 'Liberação', commissionType: 'percentage', commissionValue: 55 },
      { serviceName: 'Hidroterapia', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'karen setembro Araranguá.xlsx': {
    id: '3139c21b-db0f-4816-b994-9d391241422c',
    name: 'Dra. Karen Oliveira',
    contractType: 'clt',
    baseSalary: 450.16,
    services: [
      { serviceName: 'Natação', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Avaliação', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'Luan setembro Araranguá.xlsx': {
    id: '1a89b1d2-c14b-4223-a172-0f4abddac1eb',
    name: 'Luan (Natação)',
    contractType: 'pj',
    baseSalary: 0,
    services: [
      { serviceName: 'Natação', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Avaliação', commissionType: 'percentage', commissionValue: 50 }
    ]
  },
  'Maria Setembro Ararangua. 2.xlsx': {
    id: '550e8400-e29b-41d4-a716-446655440026',
    name: 'Dra. Maria Laura',
    contractType: 'pj',
    baseSalary: 0,
    services: [
      { serviceName: 'Pilates', commissionType: 'percentage', commissionValue: 50 },
      { serviceName: 'Liberação', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Fisioterapia', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Fisioterapia Especial', commissionType: 'percentage', commissionValue: 65 },
      { serviceName: 'Pilates Especial', commissionType: 'percentage', commissionValue: 60 }
    ]
  },
  'Patricia Setembro Ararangua.xlsx': {
    id: 'f0a3c807-35c5-4b8d-9b1b-c468aeb907d9',
    name: 'Dra. Patrícia de Freitas',
    contractType: 'clt',
    baseSalary: 846.61,
    services: [
      { serviceName: 'Natação', commissionType: 'percentage', commissionValue: 45 },
      { serviceName: 'Avaliação', commissionType: 'percentage', commissionValue: 50 },
      { serviceName: 'Coordenação', commissionType: 'fixed', commissionValue: 400 }
    ]
  }
};

function normalizeName(str) {
  if (!str) return '';
  return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ');
}

function excelSerialToDates(val) {
  if (val === null || val === undefined || val === '') return [];
  const dates = [];
  if (typeof val === 'number') {
    if (val > 46000 && val < 47000) {
      const utc_days = Math.floor(val - 25569);
      const utc_value = utc_days * 86400;
      const date_info = new Date(utc_value * 1000);
      const year = date_info.getUTCFullYear();
      const month = String(date_info.getUTCMonth() + 1).padStart(2, '0');
      const day = String(date_info.getUTCDate()).padStart(2, '0');
      dates.push(`${year}-${month}-${day}`);
    }
  } else if (typeof val === 'string') {
    const s = val.trim();
    const rangeMatch = s.match(/(\d{1,2})[\/\.]([a-zA-Z]{3}|\d{1,2})\s*[-e]\s*(\d{1,2})[\/\.]([a-zA-Z]{3}|\d{1,2})/);
    if (rangeMatch) {
      const d1 = parseInt(rangeMatch[1], 10);
      const d2 = parseInt(rangeMatch[3], 10);
      dates.push(`2026-09-${String(d1).padStart(2, '0')}`);
      dates.push(`2026-09-${String(d2).padStart(2, '0')}`);
      return dates;
    }
    const singleMatch = s.match(/^(\d{1,2})[\/\.]([a-zA-Z]{3}|\d{1,2})/);
    if (singleMatch) {
      const d = parseInt(singleMatch[1], 10);
      let m = 9;
      if (singleMatch[2].toLowerCase().includes('ago') || singleMatch[2] === '8' || singleMatch[2] === '08') m = 8;
      if (singleMatch[2].toLowerCase().includes('out') || singleMatch[2] === '10') m = 10;
      dates.push(`2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
  }
  return dates;
}

async function runSeed() {
  console.log('--- INICIANDO ALIMENTAÇÃO DO BANCO COM PLANILHAS DE SETEMBRO/2026 ---');
  
  // 1. Carregar todos os pacientes do banco para matching rápido em memória
  console.log('1. Carregando catálogo de pacientes...');
  let allPatients = [];
  let from = 0;
  const PAGE_SIZE = 1000;
  while (true) {
    const { data, error } = await supabase.from('patients').select('id, name, cpf').range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error('Erro ao ler pacientes:', error);
      return;
    }
    allPatients.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  console.log(`Carregados ${allPatients.length} pacientes.`);

  const patientMap = new Map();
  allPatients.forEach(p => {
    patientMap.set(normalizeName(p.name), p);
  });

  async function getOrCreatePatient(rawName) {
    const norm = normalizeName(rawName);
    if (patientMap.has(norm)) {
      return patientMap.get(norm);
    }
    // Partial search
    for (const [k, p] of patientMap.entries()) {
      if (k.length > 5 && (k.includes(norm) || norm.includes(k))) {
        return p;
      }
    }
    // Create new patient
    const cleanName = rawName.replace(/[*#]/g, '').trim();
    const { data, error } = await supabase.from('patients').insert([{
      name: cleanName,
      unit_id: ARARANGUA_UNIT_ID,
      status: 'Active'
    }]).select().single();

    if (error) {
      console.error('Erro ao criar paciente:', cleanName, error.message);
      return null;
    }
    patientMap.set(norm, data);
    return data;
  }

  // 2. Iterar por cada arquivo e processar
  for (const [fileName, config] of Object.entries(profConfig)) {
    const filePath = path.join(dir, fileName);
    if (!fs.existsSync(filePath)) {
      console.warn(`Arquivo não encontrado: ${fileName}`);
      continue;
    }
    console.log(`\n======================================================`);
    console.log(`Processando: ${config.name} (${fileName})`);
    console.log(`======================================================`);

    // Atualizar profissional com contract_type, baseSalary e services
    await supabase.from('professionals').update({
      contract_type: config.contractType,
      base_salary: config.baseSalary,
      services: config.services
    }).eq('id', config.id);

    const wb = XLSX.readFile(filePath);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    let currentSection = 'PRESENÇA';
    let currentServiceName = config.services[0]?.serviceName || 'Fisioterapia';

    const sessionsToInsert = [];
    const plansToUpsert = [];
    const advancesToInsert = [];

    // Limpar vales e sessões anteriores deste profissional em Setembro para evitar duplicação
    await supabase.from('employee_advances').delete().eq('professional_id', config.id).gte('advance_date', '2026-09-01').lte('advance_date', '2026-09-30');
    await supabase.from('sessions').delete().eq('professional_id', config.id).gte('date', '2026-09-01').lte('date', '2026-09-30');

    for (let r = 0; r < rawRows.length; r++) {
      const row = rawRows[r];
      const rowStr = row.map(c => String(c).trim()).filter(Boolean).join(' ');
      const upper = rowStr.toUpperCase();

      if (!upper) continue;

      // Troca de seção
      if (upper.includes('PILATES') && !upper.includes('VALOR') && !upper.includes('AULAS')) {
        currentSection = 'PILATES';
        currentServiceName = 'Pilates';
      } else if (upper.includes('FISIOTERAPIA') && !upper.includes('VALOR') && !upper.includes('AULAS')) {
        currentSection = 'FISIOTERAPIA';
        currentServiceName = upper.includes('65%') ? 'Fisioterapia Especial' : 'Fisioterapia';
      } else if (upper.includes('NATAÇÃO') && !upper.includes('VALOR') && !upper.includes('AULAS')) {
        currentSection = 'NATAÇÃO';
        currentServiceName = 'Natação';
      } else if (upper.includes('LIBERAÇÃO') || upper.includes('MASSAGEM')) {
        currentSection = 'LIBERAÇÃO';
        currentServiceName = 'Liberação / Massagem';
      } else if (upper.includes('HIDRO')) {
        currentSection = 'HIDROTERAPIA';
        currentServiceName = 'Hidroterapia';
      } else if (upper.includes('AVALIAÇ')) {
        currentSection = 'AVALIAÇÃO';
        currentServiceName = 'Avaliação';
      } else if (upper.includes('VALE') && !upper.includes('VALOR')) {
        currentSection = 'VALES';
      }

      // Processar Vales
      if (currentSection === 'VALES') {
        let desc = '';
        let amount = 0;
        for (let c = 0; c < row.length; c++) {
          const val = row[c];
          if (typeof val === 'string' && val.trim().length > 2 && isNaN(val) && !val.toUpperCase().includes('VALE') && !val.toUpperCase().includes('TOTAL') && !val.toUpperCase().includes('RECEBER')) {
            desc = val.trim();
          } else if (typeof val === 'number' && val > 0 && val < 5000) {
            amount = val;
          }
        }
        if (desc && amount > 0) {
          advancesToInsert.push({
            professional_id: config.id,
            unit_id: ARARANGUA_UNIT_ID,
            amount: amount,
            description: desc,
            advance_date: '2026-09-15',
            status: 'pending'
          });
        }
        continue;
      }

      // Processar Avaliações
      if (currentSection === 'AVALIAÇÃO') {
        let patName = '';
        let evalDate = '2026-09-15';
        let evalVal = 60;
        for (let c = 0; c < row.length; c++) {
          const cell = row[c];
          if (typeof cell === 'string' && cell.trim().length > 3 && isNaN(cell) && !cell.toUpperCase().includes('AVALIA') && !cell.toUpperCase().includes('VALOR') && !cell.toUpperCase().includes('DATA') && !cell.toUpperCase().includes('TOTAL') && !cell.toUpperCase().includes('PERSONAL') && !cell.toUpperCase().includes('RECEBER')) {
            patName = cell.trim();
          } else {
            const d = excelSerialToDates(cell);
            if (d.length > 0) evalDate = d[0];
            if (typeof cell === 'number' && cell >= 40 && cell <= 100) evalVal = cell;
          }
        }
        if (patName) {
          const patient = await getOrCreatePatient(patName);
          if (patient) {
            sessionsToInsert.push({
              patient_id: patient.id,
              professional_id: config.id,
              unit_id: ARARANGUA_UNIT_ID,
              date: evalDate,
              time: '14:00:00',
              type: 'Avaliação',
              price: evalVal,
              status: 'Realizada',
              package_session_number: 1,
              package_total_sessions: 1
            });
          }
        }
        continue;
      }

      // Processar Clientes & Atendimentos em Serviços
      let patientName = '';
      let dateCols = [];
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (typeof cell === 'string' && cell.trim().length > 3 && !patientName && isNaN(cell)) {
          const t = cell.trim().toUpperCase();
          if (!['PRESENÇA', 'AULAS', 'TOTAL', 'MENSAL', 'AULA', 'SESSÃO', 'VALOR', 'SALÁRIO', 'LISTA', 'DATA'].some(k => t.includes(k))) {
            patientName = cell.trim();
          }
        } else {
          const d = excelSerialToDates(cell);
          if (d.length > 0) dateCols.push(...d);
        }
      }

      const numbers = row.filter(c => typeof c === 'number' || (!isNaN(parseFloat(c)) && typeof c === 'string' && !String(c).includes('/')));
      if (patientName && numbers.length >= 2) {
        const numFloats = numbers.map(n => parseFloat(n));
        const total = numFloats[numFloats.length - 1];
        const aulaPrice = numFloats[numFloats.length - 2];
        const mensal = numFloats.length >= 3 ? numFloats[numFloats.length - 3] : total;
        let aulasCount = numFloats.length >= 4 ? Math.round(numFloats[numFloats.length - 4]) : (dateCols.length || 1);
        if (aulasCount <= 0) aulasCount = dateCols.length || 1;

        const patient = await getOrCreatePatient(patientName);
        if (patient) {
          // Total de sessões do pacote estimado
          const estimatedPkgTotal = mensal > 0 && aulaPrice > 0 ? Math.round(mensal / aulaPrice) : (aulasCount + 2);
          const pkgTotal = Math.max(aulasCount, estimatedPkgTotal);
          const remaining = Math.max(0, pkgTotal - aulasCount);

          plansToUpsert.push({
            patient_id: patient.id,
            name: `${currentServiceName} — Pacote ${pkgTotal}S`,
            total_sessions: pkgTotal,
            remaining_sessions: remaining,
            total_paid: mensal > 0 ? mensal : total,
            payment_status: 'paid',
            payment_date: '2026-09-01T08:00:00Z',
            expires_at: '2026-10-31'
          });

          // Inserir sessões nas datas reais
          const datesToUse = dateCols.length >= aulasCount ? dateCols.slice(0, aulasCount) : dateCols;
          // Se houver menos datas registradas que o número de aulas, espalhar no mês
          while (datesToUse.length < aulasCount) {
            const day = Math.min(28, 2 + (datesToUse.length * 3));
            datesToUse.push(`2026-09-${String(day).padStart(2, '0')}`);
          }

          datesToUse.forEach((d, idx) => {
            const h = 8 + (idx % 10);
            sessionsToInsert.push({
              patient_id: patient.id,
              professional_id: config.id,
              unit_id: ARARANGUA_UNIT_ID,
              date: d,
              time: `${String(h).padStart(2, '0')}:00:00`,
              type: currentServiceName,
              price: aulaPrice > 0 ? aulaPrice : (total / aulasCount),
              status: 'Realizada',
              package_session_number: idx + 1,
              package_total_sessions: pkgTotal
            });
          });
        }
      }
    }

    // Inserções no banco para este profissional
    console.log(`- Pacotes a registrar: ${plansToUpsert.length}`);
    console.log(`- Sessões a inserir: ${sessionsToInsert.length}`);
    console.log(`- Vales a inserir: ${advancesToInsert.length}`);

    // Batch insert plans
    if (plansToUpsert.length > 0) {
      const { error: planErr } = await supabase.from('patient_plans').insert(plansToUpsert);
      if (planErr) console.error('  Erro ao inserir planos:', planErr.message);
    }

    // Batch insert sessions (in chunks of 100)
    for (let i = 0; i < sessionsToInsert.length; i += 100) {
      const chunk = sessionsToInsert.slice(i, i + 100);
      const { error: sessErr } = await supabase.from('sessions').insert(chunk);
      if (sessErr) console.error('  Erro ao inserir sessões chunk:', sessErr.message);
    }

    // Batch insert advances
    if (advancesToInsert.length > 0) {
      const { error: advErr } = await supabase.from('employee_advances').insert(advancesToInsert);
      if (advErr) console.error('  Erro ao inserir vales:', advErr.message);
    }

    console.log(`✓ Dados de ${config.name} sincronizados com sucesso.`);
  }

  console.log('\n--- ALIMENTAÇÃO CONCLUÍDA COM SUCESSO! ---');
}

runSeed();
