import { AppLanguage, BusinessNiche, ServiceItem } from '../types';

export interface NichePresetService {
  key: string;
  name: Record<AppLanguage, string>;
  description: Record<AppLanguage, string>;
  durationMin: number;
  price: Record<AppLanguage, number>;
}

export interface NicheConfig {
  id: BusinessNiche;
  label: Record<AppLanguage, string>;
  category: Record<AppLanguage, string>;
  fontLabel: string;
  fontClassName: string;
  accentHex: string;
  accentFgHex: string;
  bgHex: string;
  coverImage: string;
  detailImage: string;
  sampleName: Record<AppLanguage, string>;
  sampleAddress: Record<AppLanguage, string>;
  sampleProfessionals: Record<AppLanguage, string[]>;
  presetServices: NichePresetService[];
}

export const NICHE_LIST: BusinessNiche[] = [
  'barberia',
  'salon_belleza',
  'spa_estetica',
  'clinica_salud',
  'fitness_entrenamiento',
  'tatuajes_arte',
];

export const NICHE_CONFIGS: Record<BusinessNiche, NicheConfig> = {
  barberia: {
    id: 'barberia',
    label: {
      es: 'Barbería',
      'pt-BR': 'Barbearia',
    },
    category: {
      es: 'Barbería & Cuidado Personal',
      'pt-BR': 'Barbearia & Cuidados Pessoais',
    },
    fontLabel: 'Outfit · Oro Cálido',
    fontClassName: 'font-["Outfit",sans-serif]',
    accentHex: '#E5B96F',
    accentFgHex: '#090A0F',
    bgHex: '#090A0F',
    coverImage: '/src/assets/images/studio_hero_backdrop_1796450378454.jpg',
    detailImage: '/src/assets/images/studio_detail_texture_1796450379326.jpg',
    sampleName: {
      es: 'Atelier Brava',
      'pt-BR': 'Barbearia Brava',
    },
    sampleAddress: {
      es: 'Av. Álvaro Obregón 142, Roma Norte',
      'pt-BR': 'Rua dos Pinheiros 218, São Paulo',
    },
    sampleProfessionals: {
      es: ['Mateo Ríos', 'Camila Duarte'],
      'pt-BR': ['Lucas Ferraz', 'Rafael Mendes'],
    },
    presetServices: [
      {
        key: 'srv-1',
        name: { es: 'Corte de Autor', 'pt-BR': 'Corte de Autor' },
        description: {
          es: 'Diagnóstico capilar, corte a tijera y máquina, lavado relajante y peinado.',
          'pt-BR': 'Diagnóstico capilar, corte na tesoura e máquina, lavagem e finalização.',
        },
        durationMin: 60,
        price: { es: 380, 'pt-BR': 85 },
      },
      {
        key: 'srv-2',
        name: { es: 'Barba & Toalla Caliente', 'pt-BR': 'Barba & Toalha Quente' },
        description: {
          es: 'Perfilado a navaja, aromaterapia con toallas calientes y bálsamo hidratante.',
          'pt-BR': 'Alinhamento na navalha, aromaterapia com toalha quente e bálsamo hidratante.',
        },
        durationMin: 30,
        price: { es: 260, 'pt-BR': 60 },
      },
      {
        key: 'srv-3',
        name: { es: 'Ritual Corte + Barba', 'pt-BR': 'Combo Corte + Barba' },
        description: {
          es: 'Servicio integral de corte personalizado, diseño de barba y exfoliación suave.',
          'pt-BR': 'Pacote completo com corte sob medida, desenho de barba e esfoliação leve.',
        },
        durationMin: 90,
        price: { es: 580, 'pt-BR': 130 },
      },
      {
        key: 'srv-4',
        name: { es: 'Limpieza Facial Express', 'pt-BR': 'Limpeza Facial Express' },
        description: {
          es: 'Vapor ozono, mascarilla purificante de carbón y masaje craneal.',
          'pt-BR': 'Vapor de ozônio, máscara purificante de carvão e massagem craniana.',
        },
        durationMin: 30,
        price: { es: 320, 'pt-BR': 75 },
      },
    ],
  },

  salon_belleza: {
    id: 'salon_belleza',
    label: {
      es: 'Salón & Uñas',
      'pt-BR': 'Salão & Unhas',
    },
    category: {
      es: 'Salón de Belleza & Uñas',
      'pt-BR': 'Salão de Beleza & Unhas',
    },
    fontLabel: 'Playfair · Rosa Editorial',
    fontClassName: 'font-["Playfair_Display",Georgia,serif]',
    accentHex: '#E8A7B8',
    accentFgHex: '#160A0F',
    bgHex: '#0E090D',
    coverImage: '/src/assets/images/niche_salon_hero_1796453719416.jpg',
    detailImage: '/src/assets/images/niche_salon_hero_1796453719416.jpg',
    sampleName: {
      es: 'Maison Nara Studio',
      'pt-BR': 'Maison Nara Beleza',
    },
    sampleAddress: {
      es: 'Calle Orizaba 94, Roma Norte',
      'pt-BR': 'Alameda Lorena 412, Jardins',
    },
    sampleProfessionals: {
      es: ['Sofía Valdés', 'Regina Lozano'],
      'pt-BR': ['Bianca Rocha', 'Juliana Alves'],
    },
    presetServices: [
      {
        key: 'sal-1',
        name: { es: 'Corte & Brushing', 'pt-BR': 'Corte & Escova' },
        description: {
          es: 'Asesoría de estilo, lavado nutritivo, corte de precisión y secado con volumen.',
          'pt-BR': 'Consultoria de estilo, lavagem nutritiva, corte de precisão e escova modelada.',
        },
        durationMin: 60,
        price: { es: 550, 'pt-BR': 140 },
      },
      {
        key: 'sal-2',
        name: { es: 'Manicure Gelish', 'pt-BR': 'Manicure em Gel' },
        description: {
          es: 'Limpieza rusa de cutícula, nivelación de uña natural y esmaltado en gel.',
          'pt-BR': 'Cutilagem detalhada, blindagem natural e esmaltação em gel de longa duração.',
        },
        durationMin: 45,
        price: { es: 360, 'pt-BR': 95 },
      },
      {
        key: 'sal-3',
        name: { es: 'Diseño de Cejas & Laminado', 'pt-BR': 'Design de Sobrancelhas & Brow' },
        description: {
          es: 'Visagismo personalizado, perfilado con pinza y laminado nutritivo.',
          'pt-BR': 'Visagismo sob medida, alinhamento dos fios e brow lamination nutritivo.',
        },
        durationMin: 45,
        price: { es: 420, 'pt-BR': 110 },
      },
      {
        key: 'sal-4',
        name: { es: 'Hidratación Capilar Profunda', 'pt-BR': 'Hidratação Capilar Profunda' },
        description: {
          es: 'Tratamiento reconstructor con aceites botánicos, vapor tibio y sellado de brillo.',
          'pt-BR': 'Tratamento reconstrutor com óleos botânicos, vapor morno e selagem de brilho.',
        },
        durationMin: 60,
        price: { es: 650, 'pt-BR': 160 },
      },
    ],
  },

  spa_estetica: {
    id: 'spa_estetica',
    label: {
      es: 'Spa & Estética',
      'pt-BR': 'Spa & Estética',
    },
    category: {
      es: 'Spa & Bienestar',
      'pt-BR': 'Spa & Bem-Estar',
    },
    fontLabel: 'Fraunces · Salvia Botánica',
    fontClassName: 'font-["Fraunces",Georgia,serif]',
    accentHex: '#86C5A7',
    accentFgHex: '#07130D',
    bgHex: '#080D0B',
    coverImage: '/src/assets/images/niche_spa_hero_1796453720708.jpg',
    detailImage: '/src/assets/images/niche_spa_hero_1796453720708.jpg',
    sampleName: {
      es: 'Calma Botánica Spa',
      'pt-BR': 'Calma Botânica Spa',
    },
    sampleAddress: {
      es: 'Av. Amsterdam 204, Condesa',
      'pt-BR': 'Rua Harmonia 530, Vila Madalena',
    },
    sampleProfessionals: {
      es: ['Elena Morales', 'Clara Ibáñez'],
      'pt-BR': ['Helena Prado', 'Marina Costa'],
    },
    presetServices: [
      {
        key: 'spa-1',
        name: { es: 'Masaje Relajante Aromático', 'pt-BR': 'Massagem Relaxante Aromática' },
        description: {
          es: 'Aceites esenciales tibios de lavanda y eucalipto para liberar tensión acumulada.',
          'pt-BR': 'Óleos essenciais mornos de lavanda e eucalipto para aliviar tensões.',
        },
        durationMin: 60,
        price: { es: 750, 'pt-BR': 190 },
      },
      {
        key: 'spa-2',
        name: { es: 'Masaje Descontracturante', 'pt-BR': 'Massagem Descontraturante' },
        description: {
          es: 'Presión profunda focalizada en espalda, cuello y hombros con piedras calientes.',
          'pt-BR': 'Pressão profunda em costas, pescoço e ombros com pedras aquecidas.',
        },
        durationMin: 60,
        price: { es: 820, 'pt-BR': 210 },
      },
      {
        key: 'spa-3',
        name: { es: 'Facial Hidratante Luminoso', 'pt-BR': 'Limpeza de Pele Luminosa' },
        description: {
          es: 'Limpieza profunda, exfoliación enzimática, ácido hialurónico y masaje kobido.',
          'pt-BR': 'Higienização profunda, peeling suave, ácido hialurônico e massagem facial.',
        },
        durationMin: 90,
        price: { es: 950, 'pt-BR': 240 },
      },
      {
        key: 'spa-4',
        name: { es: 'Drenaje Linfático', 'pt-BR': 'Drenagem Linfática' },
        description: {
          es: 'Técnica rítmica suave que favorece la circulación y reduce la retención.',
          'pt-BR': 'Técnica rítmica suave que estimula a circulação e reduz o inchaço.',
        },
        durationMin: 60,
        price: { es: 780, 'pt-BR': 195 },
      },
    ],
  },

  clinica_salud: {
    id: 'clinica_salud',
    label: {
      es: 'Salud & Clínica',
      'pt-BR': 'Saúde & Clínica',
    },
    category: {
      es: 'Consultorio & Salud',
      'pt-BR': 'Consultório & Saúde',
    },
    fontLabel: 'Manrope · Azul Clínico',
    fontClassName: 'font-["Manrope",sans-serif]',
    accentHex: '#7CC4FA',
    accentFgHex: '#071019',
    bgHex: '#080B11',
    coverImage: '/src/assets/images/niche_clinic_hero_1796453721328.jpg',
    detailImage: '/src/assets/images/niche_clinic_hero_1796453721328.jpg',
    sampleName: {
      es: 'Clínica Vitalis',
      'pt-BR': 'Clínica Vitalis',
    },
    sampleAddress: {
      es: 'Av. Masaryk 310, Polanco',
      'pt-BR': 'Av. Paulista 1420, Bela Vista',
    },
    sampleProfessionals: {
      es: ['Dra. Valeria Solís', 'Lic. Andrés Vega'],
      'pt-BR': ['Dra. Carolina Lima', 'Dr. Felipe Nogueira'],
    },
    presetServices: [
      {
        key: 'cli-1',
        name: { es: 'Consulta de Valoración', 'pt-BR': 'Consulta de Avaliação' },
        description: {
          es: 'Historial clínico completo, exploración inicial y plan de atención a medida.',
          'pt-BR': 'Anamnese completa, exame físico inicial e plano terapêutico individual.',
        },
        durationMin: 45,
        price: { es: 650, 'pt-BR': 180 },
      },
      {
        key: 'cli-2',
        name: { es: 'Sesión de Fisioterapia', 'pt-BR': 'Sessão de Fisioterapia' },
        description: {
          es: 'Terapia manual especializada, movilidad articular y ejercicios guiados.',
          'pt-BR': 'Terapia manual especializada, mobilidade articular e exercícios guiados.',
        },
        durationMin: 60,
        price: { es: 750, 'pt-BR': 200 },
      },
      {
        key: 'cli-3',
        name: { es: 'Consulta de Seguimiento', 'pt-BR': 'Consulta de Retorno' },
        description: {
          es: 'Revisión de evolución, ajuste de indicaciones y resolución de dudas.',
          'pt-BR': 'Acompanhamento de evolução, ajuste do tratamento e orientações.',
        },
        durationMin: 30,
        price: { es: 500, 'pt-BR': 140 },
      },
      {
        key: 'cli-4',
        name: { es: 'Plan Integral Personalizado', 'pt-BR': 'Plano Integral Personalizado' },
        description: {
          es: 'Evaluación avanzada con reporte digital y protocolo de seguimiento.',
          'pt-BR': 'Avaliação detalhada com relatório digital e protocolo de acompanhamento.',
        },
        durationMin: 60,
        price: { es: 900, 'pt-BR': 250 },
      },
    ],
  },

  fitness_entrenamiento: {
    id: 'fitness_entrenamiento',
    label: {
      es: 'Fitness & Pilates',
      'pt-BR': 'Fitness & Pilates',
    },
    category: {
      es: 'Estudio Fitness & Coaching',
      'pt-BR': 'Estúdio Fitness & Personal',
    },
    fontLabel: 'Archivo · Lima Atlético',
    fontClassName: 'font-["Archivo",sans-serif]',
    accentHex: '#C8E85A',
    accentFgHex: '#0B0F05',
    bgHex: '#090A0C',
    coverImage: '/src/assets/images/niche_fitness_hero_1796453722414.jpg',
    detailImage: '/src/assets/images/niche_fitness_hero_1796453722414.jpg',
    sampleName: {
      es: 'Kinetix Movement Lab',
      'pt-BR': 'Kinetix Studio Personal',
    },
    sampleAddress: {
      es: 'Calle Durango 185, Roma Norte',
      'pt-BR': 'Rua Oscar Freire 910, Pinheiros',
    },
    sampleProfessionals: {
      es: ['Coach Bruno Díaz', 'Coach Paula Mena'],
      'pt-BR': ['Coach Tiago Souza', 'Coach Amanda Reis'],
    },
    presetServices: [
      {
        key: 'fit-1',
        name: { es: 'Entrenamiento Personal 1 a 1', 'pt-BR': 'Treino Personal 1 a 1' },
        description: {
          es: 'Sesión privada de fuerza y acondicionamiento adaptada a tus objetivos.',
          'pt-BR': 'Sessão privada de força e condicionamento ajustada aos seus objetivos.',
        },
        durationMin: 60,
        price: { es: 480, 'pt-BR': 130 },
      },
      {
        key: 'fit-2',
        name: { es: 'Sesión de Pilates Reformer', 'pt-BR': 'Sessão de Pilates Reformer' },
        description: {
          es: 'Control postural, estabilidad del core y elongación asistida en reformer.',
          'pt-BR': 'Controle postural, fortalecimento do core e alongamento no reformer.',
        },
        durationMin: 60,
        price: { es: 420, 'pt-BR': 115 },
      },
      {
        key: 'fit-3',
        name: { es: 'Evaluación Física & Composición', 'pt-BR': 'Avaliação Física & Bioimpedância' },
        description: {
          es: 'Medición de composición corporal, test de movilidad y plan mensual.',
          'pt-BR': 'Análise de composição corporal, teste de mobilidade e plano mensal.',
        },
        durationMin: 45,
        price: { es: 390, 'pt-BR': 100 },
      },
      {
        key: 'fit-4',
        name: { es: 'Recuperación & Movilidad', 'pt-BR': 'Mobilidade & Recovery' },
        description: {
          es: 'Descarga muscular, estiramiento asistido y liberación miofascial.',
          'pt-BR': 'Liberação miofascial, alongamento assistido e recuperação muscular.',
        },
        durationMin: 45,
        price: { es: 350, 'pt-BR': 95 },
      },
    ],
  },

  tatuajes_arte: {
    id: 'tatuajes_arte',
    label: {
      es: 'Tatuajes & Arte',
      'pt-BR': 'Tattoo & Arte',
    },
    category: {
      es: 'Estudio de Tatuajes & Piercing',
      'pt-BR': 'Estúdio de Tattoo & Piercing',
    },
    fontLabel: 'Bricolage · Coral Tinta',
    fontClassName: 'font-["Bricolage_Grotesque",sans-serif]',
    accentHex: '#E87A5D',
    accentFgHex: '#140806',
    bgHex: '#08080B',
    coverImage: '/src/assets/images/niche_tattoo_hero_1796453722891.jpg',
    detailImage: '/src/assets/images/niche_tattoo_hero_1796453722891.jpg',
    sampleName: {
      es: 'Tinta Negra Atelier',
      'pt-BR': 'Tinta Negra Tattoo',
    },
    sampleAddress: {
      es: 'Calle Colima 320, Roma Norte',
      'pt-BR': 'Rua Augusta 1820, Consolação',
    },
    sampleProfessionals: {
      es: ['Gael Navarro', 'Lía Santoro'],
      'pt-BR': ['Caio Moura', 'Nina Ribeiro'],
    },
    presetServices: [
      {
        key: 'tat-1',
        name: { es: 'Tatuaje Fine Line Pequeño', 'pt-BR': 'Tattoo Fine Line Pequena' },
        description: {
          es: 'Pieza minimalista de hasta 6 cm en línea fina con materiales estériles.',
          'pt-BR': 'Arte minimalista de até 6 cm em traço fino com material 100% estéril.',
        },
        durationMin: 60,
        price: { es: 1200, 'pt-BR': 320 },
      },
      {
        key: 'tat-2',
        name: { es: 'Sesión de Tatuaje Mediano', 'pt-BR': 'Sessão de Tattoo Média' },
        description: {
          es: 'Diseño personalizado de 8 a 15 cm en blackwork, botánico o microrealismo.',
          'pt-BR': 'Desenho autoral de 8 a 15 cm em blackwork, botânico ou micro-realismo.',
        },
        durationMin: 120,
        price: { es: 2400, 'pt-BR': 650 },
      },
      {
        key: 'tat-3',
        name: { es: 'Piercing & Joyería Titanio', 'pt-BR': 'Piercing & Joia Titânio' },
        description: {
          es: 'Perforación aséptica con pieza inicial de titanio grado implante.',
          'pt-BR': 'Perfuração asséptica com joia inicial em titânio grau implante.',
        },
        durationMin: 30,
        price: { es: 550, 'pt-BR': 150 },
      },
      {
        key: 'tat-4',
        name: { es: 'Asesoría de Diseño Personalizado', 'pt-BR': 'Consultoria de Arte Autoral' },
        description: {
          es: 'Sesión presencial para bocetar tu proyecto, definir tamaño y cotización.',
          'pt-BR': 'Encontro para criar o rascunho da arte, definir tamanho e orçamento.',
        },
        durationMin: 30,
        price: { es: 250, 'pt-BR': 80 },
      },
    ],
  },
};

export function getNicheConfig(niche?: BusinessNiche): NicheConfig {
  return NICHE_CONFIGS[niche ?? 'barberia'] ?? NICHE_CONFIGS.barberia;
}

export function getPresetServicesForNiche(
  niche: BusinessNiche,
  lang: AppLanguage
): ServiceItem[] {
  const cfg = getNicheConfig(niche);
  return cfg.presetServices.map((item) => ({
    id: item.key,
    name: item.name[lang],
    description: item.description[lang],
    durationMin: item.durationMin,
    price: item.price[lang],
  }));
}
