import { AppLanguage, BusinessNiche, ServiceItem } from '../types';

export type NicheThemeMode = 'light' | 'dark';

export type NicheHeroVariant =
  | 'architectural_dark'
  | 'boutique_arch_light'
  | 'magazine_frame_light'
  | 'sanctuary_light'
  | 'clinical_light'
  | 'kinetic_dark'
  | 'gallery_dark';

export interface NichePresetService {
  key: string;
  name: Record<AppLanguage, string>;
  description: Record<AppLanguage, string>;
  durationMin: number;
  price: Record<AppLanguage, number>;
}

export interface NicheVoiceCopy {
  heroTagline: string;
  serviceStepTitle: string;
  professionalStepTitle: string;
  professionalRoleLabel: string;
  slotPromptHint: string;
  passHeaderTag: string;
  confirmGreeting: (firstName: string) => string;
}

export interface NicheConfig {
  id: BusinessNiche;
  themeMode: NicheThemeMode;
  heroVariant: NicheHeroVariant;
  label: Record<AppLanguage, string>;
  category: Record<AppLanguage, string>;
  styleSummary: Record<AppLanguage, string>;
  fontLabel: string;
  fontClassName: string;
  accentHex: string;
  accentFgHex: string;
  bgHex: string;
  surfaceHex: string;
  textHex: string;
  mutedHex: string;
  borderHex: string;
  radiusStyle: 'sharp' | 'soft' | 'pill' | 'editorial' | 'brutalist';
  coverImage: string;
  detailImage: string;
  sampleName: Record<AppLanguage, string>;
  sampleAddress: Record<AppLanguage, string>;
  sampleProfessionals: Record<AppLanguage, string[]>;
  copy: Record<AppLanguage, NicheVoiceCopy>;
  presetServices: NichePresetService[];
}

export const NICHE_LIST: BusinessNiche[] = [
  'barberia',
  'salon_unas',
  'estetica_pestanas',
  'salon_belleza',
  'spa_estetica',
  'clinica_salud',
  'fitness_entrenamiento',
  'tatuajes_arte',
];

export const NICHE_CONFIGS: Record<BusinessNiche, NicheConfig> = {
  barberia: {
    id: 'barberia',
    themeMode: 'dark',
    heroVariant: 'architectural_dark',
    label: {
      es: 'Barbería',
      'pt-BR': 'Barbearia',
    },
    category: {
      es: 'Barbería Clásica & Grooming',
      'pt-BR': 'Barbearia Clássica & Grooming',
    },
    styleSummary: {
      es: 'Obsidiana y latón · Esquinas precisas',
      'pt-BR': 'Obsidiana e latão · Cantos precisos',
    },
    fontLabel: 'Oswald · Latón Cepillado',
    fontClassName: 'font-["Oswald",sans-serif]',
    accentHex: '#C9A25B',
    accentFgHex: '#0B0C0E',
    bgHex: '#0C0B0A',
    surfaceHex: '#141311',
    textHex: '#F5F2EC',
    mutedHex: '#938C80',
    borderHex: 'rgba(201, 162, 91, 0.24)',
    radiusStyle: 'sharp',
    coverImage: '/src/assets/images/studio_hero_backdrop_1796450378454.webp',
    detailImage: '/src/assets/images/studio_detail_texture_1796450379326.webp',
    sampleName: {
      es: 'Atelier Brava',
      'pt-BR': 'Barbearia Brava',
    },
    sampleAddress: {
      es: 'Av. Álvaro Obregón 142, Roma Norte',
      'pt-BR': 'Rua dos Pinheiros 218, São Paulo',
    },
    sampleProfessionals: {
      es: ['Mateo Ríos', 'Diego Serrano'],
      'pt-BR': ['Lucas Ferraz', 'Rafael Mendes'],
    },
    copy: {
      es: {
        heroTagline: 'Precisión clásica, navaja caliente y horarios puntuales sin esperas.',
        serviceStepTitle: '1. Elige tu corte o ritual',
        professionalStepTitle: '2. Elige tu barbero',
        professionalRoleLabel: 'Barbero',
        slotPromptHint: 'Toca un horario libre para apartar tu sillón al instante.',
        passHeaderTag: 'Pase de barbería',
        confirmGreeting: (first) => `Tu sillón está reservado, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Precisão clássica, navalha quente e atendimento pontual sem filas.',
        serviceStepTitle: '1. Escolha seu corte ou ritual',
        professionalStepTitle: '2. Escolha seu barbeiro',
        professionalRoleLabel: 'Barbeiro',
        slotPromptHint: 'Toque em um horário livre para garantir sua cadeira agora.',
        passHeaderTag: 'Passe de barbearia',
        confirmGreeting: (first) => `Sua cadeira está reservada, ${first}`,
      },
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
        price: { es: 45, 'pt-BR': 85 },
      },
      {
        key: 'srv-2',
        name: { es: 'Barba & Toalla Caliente', 'pt-BR': 'Barba & Toalha Quente' },
        description: {
          es: 'Perfilado a navaja, aromaterapia con toallas calientes y bálsamo hidratante.',
          'pt-BR': 'Alinhamento na navalha, aromaterapia com toalha quente e bálsamo hidratante.',
        },
        durationMin: 30,
        price: { es: 30, 'pt-BR': 60 },
      },
      {
        key: 'srv-3',
        name: { es: 'Ritual Corte + Barba', 'pt-BR': 'Combo Corte + Barba' },
        description: {
          es: 'Servicio integral de corte personalizado, diseño de barba y exfoliación suave.',
          'pt-BR': 'Pacote completo com corte sob medida, desenho de barba e esfoliação leve.',
        },
        durationMin: 90,
        price: { es: 70, 'pt-BR': 130 },
      },
      {
        key: 'srv-4',
        name: { es: 'Limpieza Facial Express', 'pt-BR': 'Limpeza Facial Express' },
        description: {
          es: 'Vapor ozono, mascarilla purificante de carbón y masaje craneal.',
          'pt-BR': 'Vapor de ozônio, máscara purificante de carvão e massagem craniana.',
        },
        durationMin: 30,
        price: { es: 40, 'pt-BR': 75 },
      },
    ],
  },

  salon_unas: {
    id: 'salon_unas',
    themeMode: 'light',
    heroVariant: 'boutique_arch_light',
    label: {
      es: 'Salón de Uñas',
      'pt-BR': 'Nail Studio',
    },
    category: {
      es: 'Nail Studio & Manicura de Autor',
      'pt-BR': 'Nail Studio & Esmalteria',
    },
    styleSummary: {
      es: 'Porcelana rosa claro · Acabado gloss',
      'pt-BR': 'Porcelana rosa claro · Acabamento gloss',
    },
    fontLabel: 'Cormorant · Rosa Gloss',
    fontClassName: 'font-["Cormorant_Garamond",Georgia,serif]',
    accentHex: '#C2356E',
    accentFgHex: '#FFFFFF',
    bgHex: '#FDF8FA',
    surfaceHex: '#FFFFFF',
    textHex: '#25151E',
    mutedHex: '#7A5B6B',
    borderHex: 'rgba(194, 53, 110, 0.16)',
    radiusStyle: 'pill',
    coverImage: '/src/assets/images/niche_nails_hero_1797108224905.webp',
    detailImage: '/src/assets/images/niche_nails_hero_1797108224905.webp',
    sampleName: {
      es: 'Pétalo Nail Bar',
      'pt-BR': 'Pétala Nail Studio',
    },
    sampleAddress: {
      es: 'Calle Colima 168, Roma Norte',
      'pt-BR': 'Rua Melo Alves 340, Jardins',
    },
    sampleProfessionals: {
      es: ['Valentina Cruz', 'Camila Soto'],
      'pt-BR': ['Larissa Melo', 'Giovanna Dias'],
    },
    copy: {
      es: {
        heroTagline: 'Manicura rusa, gel estructural y nail art delicado con cita puntual.',
        serviceStepTitle: '1. Elige tu servicio de uñas',
        professionalStepTitle: '2. Elige tu manicurista',
        professionalRoleLabel: 'Manicurista',
        slotPromptHint: 'Selecciona tu hora ideal para consentir tus manos y pies.',
        passHeaderTag: 'Tu cita de uñas',
        confirmGreeting: (first) => `Tu cita de uñas está lista, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Manicure russa, banho de gel e nail art delicada com hora marcada.',
        serviceStepTitle: '1. Escolha seu serviço de unhas',
        professionalStepTitle: '2. Escolha sua nail designer',
        professionalRoleLabel: 'Nail Designer',
        slotPromptHint: 'Selecione o melhor horário para cuidar das suas unhas.',
        passHeaderTag: 'Seu horário no nail studio',
        confirmGreeting: (first) => `Seu horário de unhas está confirmado, ${first}`,
      },
    },
    presetServices: [
      {
        key: 'nail-1',
        name: { es: 'Manicura Rusa + Gelish', 'pt-BR': 'Manicure Russa + Gel' },
        description: {
          es: 'Limpieza profunda de cutícula en seco, nivelación base rubber y esmaltado en gel.',
          'pt-BR': 'Cutilagem russa a seco, nivelamento em base rubber e esmaltação em gel.',
        },
        durationMin: 60,
        price: { es: 48, 'pt-BR': 110 },
      },
      {
        key: 'nail-2',
        name: { es: 'Uñas Esculpidas PolyGel / Soft Gel', 'pt-BR': 'Alongamento em Gel / Fibra' },
        description: {
          es: 'Extensión natural y ultra resistente en largo S/M con acabado brillo espejo.',
          'pt-BR': 'Alongamento natural resistente em tamanho P/M com acabamento brilho espelhado.',
        },
        durationMin: 90,
        price: { es: 75, 'pt-BR': 185 },
      },
      {
        key: 'nail-3',
        name: { es: 'Pedicure Spa & Esmaltado Gel', 'pt-BR': 'Spa dos Pés + Esmaltação Gel' },
        description: {
          es: 'Exfoliación botánica, retiro de durezas, hidratación tibia y color impecable.',
          'pt-BR': 'Esfoliação suave, hidratação profunda, cutilagem e esmaltação duradoura.',
        },
        durationMin: 60,
        price: { es: 55, 'pt-BR': 125 },
      },
      {
        key: 'nail-4',
        name: { es: 'Retoque + Diseño Nail Art', 'pt-BR': 'Manutenção + Nail Art Autoral' },
        description: {
          es: 'Mantenimiento de crecimiento con diseño francés, chrome pearl o minimalista.',
          'pt-BR': 'Manutenção completa com francesinha, efeito perolado ou arte minimalista.',
        },
        durationMin: 75,
        price: { es: 62, 'pt-BR': 145 },
      },
    ],
  },

  estetica_pestanas: {
    id: 'estetica_pestanas',
    themeMode: 'light',
    heroVariant: 'magazine_frame_light',
    label: {
      es: 'Estética & Pestañas',
      'pt-BR': 'Estética & Cílios',
    },
    category: {
      es: 'Lash & Brow Atelier · Estética Facial',
      'pt-BR': 'Lash & Brow Atelier · Estética Facial',
    },
    styleSummary: {
      es: 'Marfil champagne · Editorial fino',
      'pt-BR': 'Marfim champagne · Editorial fino',
    },
    fontLabel: 'Bodoni · Champagne',
    fontClassName: 'font-["Bodoni_Moda",Georgia,serif]',
    accentHex: '#9A6838',
    accentFgHex: '#FFFFFF',
    bgHex: '#FAF6F0',
    surfaceHex: '#FFFFFF',
    textHex: '#1F1A15',
    mutedHex: '#76685B',
    borderHex: 'rgba(154, 104, 56, 0.19)',
    radiusStyle: 'editorial',
    coverImage: '/src/assets/images/niche_lashes_hero_1797108224052.webp',
    detailImage: '/src/assets/images/niche_lashes_hero_1797108224052.webp',
    sampleName: {
      es: 'Atelier Mirada & Piel',
      'pt-BR': 'Atelier Olhar & Pele',
    },
    sampleAddress: {
      es: 'Av. Presidente Masaryk 198, Polanco',
      'pt-BR': 'Rua Bela Cintra 1240, Jardins',
    },
    sampleProfessionals: {
      es: ['Renata Campos', 'Isabella Mora'],
      'pt-BR': ['Beatriz Nogueira', 'Isadora Tavares'],
    },
    copy: {
      es: {
        heroTagline: 'Diseño de mirada, lifting de pestañas y estética facial con técnica delicada.',
        serviceStepTitle: '1. Elige tu tratamiento',
        professionalStepTitle: '2. Elige tu especialista',
        professionalRoleLabel: 'Especialista',
        slotPromptHint: 'Reserva tu espacio en cabina con atención exclusiva.',
        passHeaderTag: 'Cita de estética',
        confirmGreeting: (first) => `Tu sesión en cabina está lista, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Design do olhar, lash lifting e estética facial com técnica delicada.',
        serviceStepTitle: '1. Escolha seu procedimento',
        professionalStepTitle: '2. Escolha sua especialista',
        professionalRoleLabel: 'Especialista',
        slotPromptHint: 'Reserve seu horário em cabine com atendimento exclusivo.',
        passHeaderTag: 'Agendamento de estética',
        confirmGreeting: (first) => `Seu atendimento está confirmado, ${first}`,
      },
    },
    presetServices: [
      {
        key: 'lash-1',
        name: { es: 'Lifting de Pestañas + Keratina', 'pt-BR': 'Lash Lifting + Nutrição' },
        description: {
          es: 'Curvatura natural desde la raíz, tinte negro profundo y nutrición con keratina.',
          'pt-BR': 'Curvatura natural desde a raiz, tintura intensa e nutrição com queratina.',
        },
        durationMin: 60,
        price: { es: 58, 'pt-BR': 150 },
      },
      {
        key: 'lash-2',
        name: { es: 'Extensiones Efecto Seda / Volumen', 'pt-BR': 'Extensão Fio a Fio / Brasileiro' },
        description: {
          es: 'Mapeo personalizado según tu ojo con fibras ultraligeras de acabado natural.',
          'pt-BR': 'Mapping personalizado para o seu olhar com fios ultraleves e acabamento natural.',
        },
        durationMin: 90,
        price: { es: 85, 'pt-BR': 210 },
      },
      {
        key: 'lash-3',
        name: { es: 'Brow Lamination & Visagismo', 'pt-BR': 'Brow Lamination & Design' },
        description: {
          es: 'Alisado direccional de cejas, diseño con hilo/pinza y tinte híbrido suave.',
          'pt-BR': 'Alinhamento dos fios, design estratégico e tintura suave de longa duração.',
        },
        durationMin: 45,
        price: { es: 52, 'pt-BR': 135 },
      },
      {
        key: 'lash-4',
        name: { es: 'Limpieza Facial + Dermaplaning', 'pt-BR': 'Limpeza de Pele + Dermaplaning' },
        description: {
          es: 'Renovación epidérmica indolora, extracción suave, sérum de vitamina C y LED.',
          'pt-BR': 'Renovação suave da pele, extração delicada, sérum antioxidante e LED terapia.',
        },
        durationMin: 75,
        price: { es: 95, 'pt-BR': 230 },
      },
    ],
  },

  salon_belleza: {
    id: 'salon_belleza',
    themeMode: 'light',
    heroVariant: 'boutique_arch_light',
    label: {
      es: 'Salón de Belleza',
      'pt-BR': 'Salão de Beleza',
    },
    category: {
      es: 'Salón de Belleza & Hair Atelier',
      'pt-BR': 'Salão de Beleza & Hair Atelier',
    },
    styleSummary: {
      es: 'Alabastro y ciruela · Revista de autor',
      'pt-BR': 'Alabastro e ameixa · Editorial chic',
    },
    fontLabel: 'Playfair · Ciruela Editorial',
    fontClassName: 'font-["Playfair_Display",Georgia,serif]',
    accentHex: '#8A2B54',
    accentFgHex: '#FFFFFF',
    bgHex: '#FBF7F8',
    surfaceHex: '#FFFFFF',
    textHex: '#23141C',
    mutedHex: '#745B66',
    borderHex: 'rgba(138, 43, 84, 0.16)',
    radiusStyle: 'editorial',
    coverImage: '/src/assets/images/niche_salon_hero_1796453719416.webp',
    detailImage: '/src/assets/images/niche_salon_hero_1796453719416.webp',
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
    copy: {
      es: {
        heroTagline: 'Colorimetría, corte de precisión y cuidado capilar en ambiente editorial.',
        serviceStepTitle: '1. Elige tu servicio de cabello',
        professionalStepTitle: '2. Elige tu estilista',
        professionalRoleLabel: 'Estilista',
        slotPromptHint: 'Elige tu horario disponible para reservar con tu estilista.',
        passHeaderTag: 'Cita en salón',
        confirmGreeting: (first) => `Te esperamos en el salón, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Colorimetria, corte de precisão e terapia capilar em ambiente editorial.',
        serviceStepTitle: '1. Escolha seu serviço capilar',
        professionalStepTitle: '2. Escolha sua cabeleireira',
        professionalRoleLabel: 'Estilista',
        slotPromptHint: 'Escolha seu horário disponível para reservar com a equipe.',
        passHeaderTag: 'Seu horário no salão',
        confirmGreeting: (first) => `Esperamos você no salão, ${first}`,
      },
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
        price: { es: 65, 'pt-BR': 140 },
      },
      {
        key: 'sal-2',
        name: { es: 'Balayage / Iluminación Suave', 'pt-BR': 'Mechas & Iluminado Natural' },
        description: {
          es: 'Diseño de luz personalizado con protector de enlaces y matizado brillante.',
          'pt-BR': 'Design de luz sob medida com proteção dos fios e tonalização luminosa.',
        },
        durationMin: 120,
        price: { es: 145, 'pt-BR': 360 },
      },
      {
        key: 'sal-3',
        name: { es: 'Peinado Social & Ondas', 'pt-BR': 'Penteado & Ondas Editorial' },
        description: {
          es: 'Preparación térmica, ondas pulidas o recogido elegante de larga duración.',
          'pt-BR': 'Preparação térmica, ondas polidas ou preso elegante de alta fixação.',
        },
        durationMin: 60,
        price: { es: 60, 'pt-BR': 150 },
      },
      {
        key: 'sal-4',
        name: { es: 'Hidratación Capilar Profunda', 'pt-BR': 'Terapia Capilar Profunda' },
        description: {
          es: 'Tratamiento reconstructor con aceites botánicos, vapor tibio y sellado de brillo.',
          'pt-BR': 'Tratamento reconstrutor com óleos botânicos, vapor morno e selagem de brilho.',
        },
        durationMin: 60,
        price: { es: 75, 'pt-BR': 160 },
      },
    ],
  },

  spa_estetica: {
    id: 'spa_estetica',
    themeMode: 'light',
    heroVariant: 'sanctuary_light',
    label: {
      es: 'Spa & Bienestar',
      'pt-BR': 'Spa & Bem-Estar',
    },
    category: {
      es: 'Spa & Santuario Botánico',
      'pt-BR': 'Spa & Santuário Botânico',
    },
    styleSummary: {
      es: 'Lino piedra y eucalipto · Calma orgánica',
      'pt-BR': 'Linho pedra e eucalipto · Calma orgânica',
    },
    fontLabel: 'Fraunces · Eucalipto',
    fontClassName: 'font-["Fraunces",Georgia,serif]',
    accentHex: '#2A684C',
    accentFgHex: '#FFFFFF',
    bgHex: '#F2F5F1',
    surfaceHex: '#FAFBF9',
    textHex: '#16241C',
    mutedHex: '#596E61',
    borderHex: 'rgba(42, 104, 76, 0.16)',
    radiusStyle: 'pill',
    coverImage: '/src/assets/images/niche_spa_hero_1796453720708.webp',
    detailImage: '/src/assets/images/niche_spa_hero_1796453720708.webp',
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
    copy: {
      es: {
        heroTagline: 'Tu pausa de descanso, aromaterapia y renovación corporal sin prisas.',
        serviceStepTitle: '1. Elige tu experiencia de spa',
        professionalStepTitle: '2. Elige tu terapeuta',
        professionalRoleLabel: 'Terapeuta',
        slotPromptHint: 'Escoge el momento ideal para desconectar y renovar tu energía.',
        passHeaderTag: 'Pase de bienestar',
        confirmGreeting: (first) => `Tu momento de calma está reservado, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Sua pausa de descanso, aromaterapia e renovação corporal sem pressa.',
        serviceStepTitle: '1. Escolha sua experiência de spa',
        professionalStepTitle: '2. Escolha sua terapeuta',
        professionalRoleLabel: 'Terapeuta',
        slotPromptHint: 'Selecione o horário ideal para relaxar e restaurar sua energia.',
        passHeaderTag: 'Passe de bem-estar',
        confirmGreeting: (first) => `Seu momento de calma está reservado, ${first}`,
      },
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
        price: { es: 85, 'pt-BR': 190 },
      },
      {
        key: 'spa-2',
        name: { es: 'Masaje Descontracturante', 'pt-BR': 'Massagem Descontraturante' },
        description: {
          es: 'Presión profunda focalizada en espalda, cuello y hombros con piedras calientes.',
          'pt-BR': 'Pressão profunda em costas, pescoço e ombros com pedras aquecidas.',
        },
        durationMin: 60,
        price: { es: 95, 'pt-BR': 210 },
      },
      {
        key: 'spa-3',
        name: { es: 'Facial Hidratante Luminoso', 'pt-BR': 'Limpeza de Pele Luminosa' },
        description: {
          es: 'Limpieza profunda, exfoliación enzimática, ácido hialurónico y masaje kobido.',
          'pt-BR': 'Higienização profunda, peeling suave, ácido hialurônico e massagem facial.',
        },
        durationMin: 90,
        price: { es: 110, 'pt-BR': 240 },
      },
      {
        key: 'spa-4',
        name: { es: 'Drenaje Linfático', 'pt-BR': 'Drenagem Linfática' },
        description: {
          es: 'Técnica rítmica suave que favorece la circulación y reduce la retención.',
          'pt-BR': 'Técnica rítmica suave que estimula a circulação e reduz o inchaço.',
        },
        durationMin: 60,
        price: { es: 90, 'pt-BR': 195 },
      },
    ],
  },

  clinica_salud: {
    id: 'clinica_salud',
    themeMode: 'light',
    heroVariant: 'clinical_light',
    label: {
      es: 'Salud & Clínica',
      'pt-BR': 'Saúde & Clínica',
    },
    category: {
      es: 'Consultorio & Salud Especializada',
      'pt-BR': 'Consultório & Saúde Especializada',
    },
    styleSummary: {
      es: 'Blanco clínico y cobalto pizarra · Precisión suiza',
      'pt-BR': 'Branco clínico e cobalto ardósia · Precisão suíça',
    },
    fontLabel: 'Manrope · Azul Cobalto',
    fontClassName: 'font-["Manrope",sans-serif]',
    accentHex: '#1A4D73',
    accentFgHex: '#FFFFFF',
    bgHex: '#F6F8FA',
    surfaceHex: '#FFFFFF',
    textHex: '#0F172A',
    mutedHex: '#64748B',
    borderHex: 'rgba(26, 77, 115, 0.16)',
    radiusStyle: 'soft',
    coverImage: '/src/assets/images/niche_clinic_hero_1796453721328.webp',
    detailImage: '/src/assets/images/niche_clinic_hero_1796453721328.webp',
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
    copy: {
      es: {
        heroTagline: 'Atención clínica puntual, valoración detallada y seguimiento profesional.',
        serviceStepTitle: '1. Selecciona tu consulta',
        professionalStepTitle: '2. Elige tu especialista',
        professionalRoleLabel: 'Especialista',
        slotPromptHint: 'Selecciona una fecha y hora confirmada en agenda clínica.',
        passHeaderTag: 'Confirmación clínica',
        confirmGreeting: (first) => `Tu consulta está programada, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Atendimento clínico pontual, avaliação detalhada e acompanhamento dedicado.',
        serviceStepTitle: '1. Selecione sua consulta',
        professionalStepTitle: '2. Escolha seu especialista',
        professionalRoleLabel: 'Especialista',
        slotPromptHint: 'Selecione o horário confirmado na agenda do consultório.',
        passHeaderTag: 'Confirmação clínica',
        confirmGreeting: (first) => `Sua consulta está agendada, ${first}`,
      },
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
        price: { es: 75, 'pt-BR': 180 },
      },
      {
        key: 'cli-2',
        name: { es: 'Sesión de Fisioterapia', 'pt-BR': 'Sessão de Fisioterapia' },
        description: {
          es: 'Terapia manual especializada, movilidad articular y ejercicios guiados.',
          'pt-BR': 'Terapia manual especializada, mobilidade articular e exercícios guiados.',
        },
        durationMin: 60,
        price: { es: 85, 'pt-BR': 200 },
      },
      {
        key: 'cli-3',
        name: { es: 'Consulta de Seguimiento', 'pt-BR': 'Consulta de Retorno' },
        description: {
          es: 'Revisión de evolución, ajuste de indicaciones y resolución de dudas.',
          'pt-BR': 'Acompanhamento de evolução, ajuste do tratamento e orientações.',
        },
        durationMin: 30,
        price: { es: 55, 'pt-BR': 140 },
      },
      {
        key: 'cli-4',
        name: { es: 'Plan Integral Personalizado', 'pt-BR': 'Plano Integral Personalizado' },
        description: {
          es: 'Evaluación avanzada con reporte digital y protocolo de seguimiento.',
          'pt-BR': 'Avaliação detalhada com relatório digital e protocolo de acompanhamento.',
        },
        durationMin: 60,
        price: { es: 110, 'pt-BR': 250 },
      },
    ],
  },

  fitness_entrenamiento: {
    id: 'fitness_entrenamiento',
    themeMode: 'dark',
    heroVariant: 'kinetic_dark',
    label: {
      es: 'Fitness & Pilates',
      'pt-BR': 'Fitness & Pilates',
    },
    category: {
      es: 'Estudio Fitness & Coaching',
      'pt-BR': 'Estúdio Fitness & Personal',
    },
    styleSummary: {
      es: 'Asfalto mate y terracota · Precisión atlética',
      'pt-BR': 'Asfalto fosco e terracota · Precisão atlética',
    },
    fontLabel: 'Barlow · Terracota',
    fontClassName: 'font-["Barlow_Condensed",sans-serif]',
    accentHex: '#D95D39',
    accentFgHex: '#FFFFFF',
    bgHex: '#0D0E10',
    surfaceHex: '#15171A',
    textHex: '#F4F5F6',
    mutedHex: '#8C939E',
    borderHex: 'rgba(217, 93, 57, 0.24)',
    radiusStyle: 'sharp',
    coverImage: '/src/assets/images/niche_fitness_hero_1796453722414.webp',
    detailImage: '/src/assets/images/niche_fitness_hero_1796453722414.webp',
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
    copy: {
      es: {
        heroTagline: 'Entrenamiento enfocado en fuerza, técnica y progreso medible cada semana.',
        serviceStepTitle: '1. Elige tu sesión',
        professionalStepTitle: '2. Elige tu coach',
        professionalRoleLabel: 'Coach',
        slotPromptHint: 'Bloquea tu hora de entrenamiento y asegura tu cupo.',
        passHeaderTag: 'Sesión confirmada',
        confirmGreeting: (first) => `Sesión bloqueada, a entrenar ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Treinos focados em força, técnica e evolução mensurável toda semana.',
        serviceStepTitle: '1. Escolha sua sessão',
        professionalStepTitle: '2. Escolha seu coach',
        professionalRoleLabel: 'Coach',
        slotPromptHint: 'Bloqueie seu horário de treino e garanta sua vaga.',
        passHeaderTag: 'Treino confirmado',
        confirmGreeting: (first) => `Treino garantido, foco total ${first}`,
      },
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
        price: { es: 60, 'pt-BR': 130 },
      },
      {
        key: 'fit-2',
        name: { es: 'Sesión de Pilates Reformer', 'pt-BR': 'Sessão de Pilates Reformer' },
        description: {
          es: 'Control postural, estabilidad del core y elongación asistida en reformer.',
          'pt-BR': 'Controle postural, fortalecimento do core e alongamento no reformer.',
        },
        durationMin: 60,
        price: { es: 50, 'pt-BR': 115 },
      },
      {
        key: 'fit-3',
        name: { es: 'Evaluación Física & Composición', 'pt-BR': 'Avaliação Física & Bioimpedância' },
        description: {
          es: 'Medición de composición corporal, test de movilidad y plan mensual.',
          'pt-BR': 'Análise de composição corporal, teste de mobilidade e plano mensal.',
        },
        durationMin: 45,
        price: { es: 45, 'pt-BR': 100 },
      },
      {
        key: 'fit-4',
        name: { es: 'Recuperación & Movilidad', 'pt-BR': 'Mobilidade & Recovery' },
        description: {
          es: 'Descarga muscular, estiramiento asistido y liberación miofascial.',
          'pt-BR': 'Liberação miofascial, alongamento assistido e recuperação muscular.',
        },
        durationMin: 45,
        price: { es: 40, 'pt-BR': 95 },
      },
    ],
  },

  tatuajes_arte: {
    id: 'tatuajes_arte',
    themeMode: 'dark',
    heroVariant: 'gallery_dark',
    label: {
      es: 'Tatuajes & Arte',
      'pt-BR': 'Tattoo & Arte',
    },
    category: {
      es: 'Estudio de Tatuajes & Piercing',
      'pt-BR': 'Estúdio de Tattoo & Piercing',
    },
    styleSummary: {
      es: 'Tinta negra y bermellón · Galería recta',
      'pt-BR': 'Tinta preta e vermelhão · Galeria reta',
    },
    fontLabel: 'Bricolage · Bermellón Tinta',
    fontClassName: 'font-["Bricolage_Grotesque",sans-serif]',
    accentHex: '#E85D4A',
    accentFgHex: '#FFFFFF',
    bgHex: '#08080A',
    surfaceHex: '#121216',
    textHex: '#F3EFEA',
    mutedHex: '#9C9690',
    borderHex: 'rgba(232, 93, 74, 0.25)',
    radiusStyle: 'brutalist',
    coverImage: '/src/assets/images/niche_tattoo_hero_1796453722891.webp',
    detailImage: '/src/assets/images/niche_tattoo_hero_1796453722891.webp',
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
    copy: {
      es: {
        heroTagline: 'Arte autoral en piel, bioseguridad certificada y diseño a medida.',
        serviceStepTitle: '1. Elige tu formato de sesión',
        professionalStepTitle: '2. Elige tu artista',
        professionalRoleLabel: 'Artista',
        slotPromptHint: 'Reserva tu bloque en estudio con material 100% estéril.',
        passHeaderTag: 'Cita de estudio',
        confirmGreeting: (first) => `Tu sesión en estudio está confirmada, ${first}`,
      },
      'pt-BR': {
        heroTagline: 'Arte autoral na pele, biossegurança certificada e projeto sob medida.',
        serviceStepTitle: '1. Escolha o formato da sessão',
        professionalStepTitle: '2. Escolha seu artista',
        professionalRoleLabel: 'Artista',
        slotPromptHint: 'Reserve seu bloco no estúdio com material 100% estéril.',
        passHeaderTag: 'Sessão no estúdio',
        confirmGreeting: (first) => `Sua sessão no estúdio está confirmada, ${first}`,
      },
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
        price: { es: 120, 'pt-BR': 320 },
      },
      {
        key: 'tat-2',
        name: { es: 'Sesión de Tatuaje Mediano', 'pt-BR': 'Sessão de Tattoo Média' },
        description: {
          es: 'Diseño personalizado de 8 a 15 cm en blackwork, botánico o microrealismo.',
          'pt-BR': 'Desenho autoral de 8 a 15 cm em blackwork, botânico ou micro-realismo.',
        },
        durationMin: 120,
        price: { es: 240, 'pt-BR': 650 },
      },
      {
        key: 'tat-3',
        name: { es: 'Piercing & Joyería Titanio', 'pt-BR': 'Piercing & Joia Titânio' },
        description: {
          es: 'Perforación aséptica con pieza inicial de titanio grado implante.',
          'pt-BR': 'Perfuração asséptica com joia inicial em titânio grau implante.',
        },
        durationMin: 30,
        price: { es: 65, 'pt-BR': 150 },
      },
      {
        key: 'tat-4',
        name: { es: 'Asesoría de Diseño Personalizado', 'pt-BR': 'Consultoria de Arte Autoral' },
        description: {
          es: 'Sesión presencial para bocetar tu proyecto, definir tamaño y cotización.',
          'pt-BR': 'Encontro para criar o rascunho da arte, definir tamanho e orçamento.',
        },
        durationMin: 30,
        price: { es: 30, 'pt-BR': 80 },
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

function normalizeMatchText(value?: string): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Translates a business category when it matches one of the built-in niche labels/categories.
 * Leaves custom owner-authored categories untouched.
 */
export function resolveLocalizedNicheCategory(
  niche: BusinessNiche | undefined,
  rawCategory: string | undefined,
  lang: AppLanguage
): string {
  const clean = rawCategory?.trim() ?? '';
  const fallbackCfg = getNicheConfig(niche);
  if (!clean) return fallbackCfg.category[lang];

  const norm = normalizeMatchText(clean);
  if (
    norm === 'barbearia & cuidados masculinos' ||
    norm === 'barberia & cuidados masculinos'
  ) {
    return lang === 'pt-BR'
      ? 'Barbearia & Cuidados Masculinos'
      : 'Barbería & Cuidado Masculino';
  }

  for (const id of NICHE_LIST) {
    const cfg = NICHE_CONFIGS[id];
    const candidates = [
      cfg.category.es,
      cfg.category['pt-BR'],
      cfg.label.es,
      cfg.label['pt-BR'],
    ];
    if (candidates.some((c) => normalizeMatchText(c) === norm)) {
      return cfg.category[lang];
    }
  }
  return clean;
}

/**
 * Translates a service name/description synchronously when it matches one of the niche's preset services.
 */
export function resolveLocalizedPresetService(
  niche: BusinessNiche | undefined,
  service: Pick<ServiceItem, 'name' | 'description'>,
  lang: AppLanguage
): { name: string; description?: string; matched: boolean } {
  const cfg = getNicheConfig(niche);
  const normName = normalizeMatchText(service.name);
  const preset = cfg.presetServices.find(
    (p) =>
      normalizeMatchText(p.name.es) === normName ||
      normalizeMatchText(p.name['pt-BR']) === normName
  );
  if (!preset) {
    return { name: service.name, description: service.description, matched: false };
  }
  const normDesc = normalizeMatchText(service.description);
  const descMatches =
    !normDesc ||
    normalizeMatchText(preset.description.es) === normDesc ||
    normalizeMatchText(preset.description['pt-BR']) === normDesc;
  return {
    name: preset.name[lang],
    description: descMatches ? preset.description[lang] : service.description,
    matched: true,
  };
}
