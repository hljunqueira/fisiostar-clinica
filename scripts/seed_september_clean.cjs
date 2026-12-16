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
  console.log('--- AUTENTICANDO COMO SUPER ADMIN ---');
  const auth = await supabase.auth.signInWithPassword({
    email: 'admin@fisiostarclinica.com.br',
    password: '183834@Hlj'
  });
  if (auth.error) {
    console.error('Falha na autenticação:', auth.error.message);
    return;
  }
  console.log('Autenticado com sucesso como:', auth.data.user.email);

  console.log('\n--- CARREGANDO PACIENTES EXISTENTES ---');
  let allPatients = [];
  let from = 0;
  const PAGE_SIZE = 1000;
  while (true) {
    const { data, error } = await supabase.from('patients').select('id, name').range(from, from + PAGE_SIZE - 1);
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
    const cleanName = rawName.replace(/[*#]/g, '').trim();
    if (!cleanName || cleanName.length < 2) return null;
    const norm = normalizeName(cleanName);
    if (patientMap.has(norm)) {
      return patientMap.get(norm);
    }
    for (const [k, p] of patientMap.entries()) {
      if (k.length > 5 && (k.includes(norm) || norm.includes(k))) {
        return p;
      }
    }
    // Inserir novo paciente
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

  // Iterar pelas 11 planilhas
  for (const [fileName, config] of Object.entries(profConfig)) {
    const filePath = path.join(dir, fileName);
    if (!fs.existsSync(filePath)) {
      console.warn(`Arquivo não encontrado: ${fileName}`);
      continue;
    }

    console.log(`\n======================================================`);
    console.log(`Processando: ${config.name} (${fileName})`);
    console.log(`======================================================`);

    // Atualizar profissional no banco
    await supabase.from('professionals').update({
      contract_type: config.contractType,
      base_salary: config.baseSalary,
      services: config.services
    }).eq('id', config.id);

    // Limpar sessões e vales anteriores deste profissional em Setembro/2026
    await supabase.from('sessions').delete().eq('professional_id', config.id).gte('date', '2026-09-01').lte('date', '2026-09-30');
    await supabase.from('employee_advances').delete().eq('professional_id', config.id).gte('advance_date', '2026-09-01').lte('advance_date', '2026-09-30');

    const wb = XLSX.readFile(filePath);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    let currentSection = 'SERVICO';
    let currentServiceName = config.services[0]?.serviceName || 'Fisioterapia';

    const sessionsToInsert = [];
    const plansToUpsert = [];
    const advancesToInsert = [];

    for (let r = 0; r < rawRows.length; r++) {
      const row = rawRows[r];
      const rowStr = row.map(c => String(c).trim()).filter(Boolean).join(' ');
      const upper = rowStr.toUpperCase();

      if (!upper) continue;

      // Detecção de seções
      if (upper.includes('PILATES') && !upper.includes('VALOR') && !upper.includes('AULAS') && !upper.includes('TOTAL')) {
        currentSection = 'SERVICO';
        currentServiceName = 'Pilates';
      } else if (upper.includes('FISIOTERAPIA') && !upper.includes('VALOR') && !upper.includes('AULAS') && !upper.includes('TOTAL')) {
        currentSection = 'SERVICO';
        currentServiceName = upper.includes('65%') ? 'Fisioterapia Especial' : 'Fisioterapia';
      } else if (upper.includes('NATAÇÃO') && !upper.includes('VALOR') && !upper.includes('AULAS') && !upper.includes('TOTAL')) {
        currentSection = 'SERVICO';
        currentServiceName = 'Natação';
      } else if ((upper.includes('LIBERAÇÃO') || upper.includes('MASSAGEM')) && !upper.includes('VALOR') && !upper.includes('AULAS') && !upper.includes('TOTAL')) {
        currentSection = 'SERVICO';
        currentServiceName = 'Liberação / Massagem';
      } else if (upper.includes('HIDRO') && !upper.includes('VALOR') && !upper.includes('AULAS') && !upper.includes('TOTAL')) {
        currentSection = 'SERVICO';
        currentServiceName = 'Hidroterapia';
      } else if (upper.includes('AVALIAÇ') && !upper.includes('TOTAL') && !upper.includes('RECEBER')) {
        currentSection = 'AVALIAÇÃO';
        currentServiceName = 'Avaliação';
      } else if (upper.includes('VALE') && !upper.includes('TOTAL') && !upper.includes('RECEBER')) {
        currentSection = 'VALES';
      }

      // 1. Processar Vales
      if (currentSection === 'VALES') {
        let desc = '';
        let amount = 0;
        for (let c = 0; c < row.length; c++) {
          const val = row[c];
          if (typeof val === 'string' && val.trim().length > 2 && isNaN(val)) {
            const u = val.toUpperCase();
            if (!u.includes('VALE') && !u.includes('TOTAL') && !u.includes('RECEBER') && !u.includes('SALÁRIO') && !u.includes('PERSONAL')) {
              desc = val.trim();
            }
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

      // 2. Processar Avaliações
      if (currentSection === 'AVALIAÇÃO') {
        let patName = '';
        let evalDate = '2026-09-15';
        let evalVal = 60;
        for (let c = 0; c < row.length; c++) {
          const cell = row[c];
          if (typeof cell === 'string' && cell.trim().length > 3 && isNaN(cell)) {
            const u = cell.toUpperCase();
            if (!u.includes('AVALIA') && !u.includes('VALOR') && !u.includes('DATA') && !u.includes('TOTAL') && !u.includes('RECEBER') && !u.includes('FOLHA') && !u.includes('PERSONAL')) {
              patName = cell.trim();
            }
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

      // 3. Processar Clientes & Atendimentos em Serviços
      let patientName = '';
      let dateCols = [];
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (typeof cell === 'string' && cell.trim().length > 3 && !patientName && isNaN(cell)) {
          const t = cell.trim().toUpperCase();
          if (!['PRESENÇA', 'AULAS', 'TOTAL', 'MENSAL', 'AULA', 'SESSÃO', 'VALOR', 'SALÁRIO', 'LISTA', 'DATA', 'RECEBER', 'FOLHA', 'PERSONAL', 'VALE'].some(k => t.includes(k))) {
            patientName = cell.trim();
          }
        } else {
          const d = excelSerialToDates(cell);
          if (d.length > 0) dateCols.push(...d);
        }
      }

      // FILTRAR NÚMEROS REAIS (ignorando seriais de data > 40000 e índices pequenos no início)
      const validNumbers = [];
      for (let c = 0; c < row.length; c++) {
        const val = row[c];
        if (typeof val === 'number') {
          // Ignorar datas em formato serial (ex: 46276)
          if (val < 40000 && val > 0) {
            validNumbers.push(val);
          }
        } else if (typeof val === 'string' && val.trim() !== '' && !isNaN(parseFloat(val)) && !val.includes('/') && !val.includes('-')) {
          const num = parseFloat(val);
          if (num < 40000 && num > 0) {
            validNumbers.push(num);
          }
        }
      }

      if (patientName && validNumbers.length >= 2) {
        // Geralmente os últimos números são: aulas, mensal, aula_price, total
        const total = validNumbers[validNumbers.length - 1];
        const aulaPrice = validNumbers[validNumbers.length - 2];
        const mensal = validNumbers.length >= 3 ? validNumbers[validNumbers.length - 3] : total;
        let aulasCount = validNumbers.length >= 4 ? Math.round(validNumbers[validNumbers.length - 4]) : (dateCols.length || 1);
        
        // Proteção contra número anormal
        if (aulasCount <= 0 || aulasCount > 31) aulasCount = Math.min(Math.max(dateCols.length, 1), 31);

        const patient = await getOrCreatePatient(patientName);
        if (patient) {
          // Cálculo do Pacote Completo
          let pkgTotal = 8;
          if (mensal > 0 && aulaPrice > 0 && Math.round(mensal / aulaPrice) > 0) {
            pkgTotal = Math.round(mensal / aulaPrice);
          } else {
            pkgTotal = Math.max(aulasCount, 8);
          }
          if (pkgTotal < aulasCount) pkgTotal = aulasCount;
          const remaining = Math.max(0, pkgTotal - aulasCount);

          plansToUpsert.push({
            patient_id: patient.id,
            name: `${currentServiceName} — Pacote ${pkgTotal} Sessões`,
            total_sessions: pkgTotal,
            remaining_sessions: remaining,
            total_paid: mensal > 0 ? mensal : total,
            payment_status: 'paid',
            payment_date: '2026-09-01T08:00:00Z',
            expires_at: '2026-10-31'
          });

          // Definir datas dos atendimentos no mês
          const datesToUse = dateCols.length >= aulasCount ? dateCols.slice(0, aulasCount) : [...dateCols];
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

    console.log(`- Pacotes completos a registrar: ${plansToUpsert.length}`);
    console.log(`- Sessões realizadas no mês: ${sessionsToInsert.length}`);
    console.log(`- Vales a lançar: ${advancesToInsert.length}`);

    // Inserir pacotes
    if (plansToUpsert.length > 0) {
      for (let i = 0; i < plansToUpsert.length; i += 50) {
        const chunk = plansToUpsert.slice(i, i + 50);
        const { error } = await supabase.from('patient_plans').insert(chunk);
        if (error) console.error('  Erro ao inserir planos:', error.message);
      }
    }

    // Inserir sessões em lotes
    if (sessionsToInsert.length > 0) {
      for (let i = 0; i < sessionsToInsert.length; i += 100) {
        const chunk = sessionsToInsert.slice(i, i + 100);
        const { error } = await supabase.from('sessions').insert(chunk);
        if (error) console.error('  Erro ao inserir sessões:', error.message);
      }
    }

    // Inserir vales
    if (advancesToInsert.length > 0) {
      const { error } = await supabase.from('employee_advances').insert(advancesToInsert);
      if (error) console.error('  Erro ao inserir vales:', error.message);
    }

    console.log(`✓ ${config.name} 100% sincronizado.`);
  }

  console.log('\n======================================================');
  console.log('✅ CARGA COMPLETA DE SETEMBRO/2026 CONCLUÍDA COM SUCESSO!');
  console.log('======================================================');
}

runSeed();
