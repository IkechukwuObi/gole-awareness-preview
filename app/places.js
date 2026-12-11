// Where each course's incident takes place. No Three.js here, so the 2D app can use it too.
export const CITY = {
  johannesburg: [28.05, -26.2], sandton: [28.06, -26.11], pretoria: [28.19, -25.75], midrand: [28.13, -25.99], soweto: [27.86, -26.27],
  capetown: [18.42, -33.92], stellenbosch: [18.86, -33.93], durban: [31.02, -29.86], gqeberha: [25.6, -33.96], eastlondon: [27.9, -33.0],
  bloemfontein: [26.2, -29.1], polokwane: [29.45, -23.9], mbombela: [30.97, -25.47], kimberley: [24.76, -28.74], rustenburg: [27.24, -25.67],
  george: [22.46, -33.96], richardsbay: [32.04, -28.78], upington: [21.25, -28.45], pietermaritzburg: [30.38, -29.6]
};
// Where each incident happens. Courses without an entry are placed in Johannesburg.
// Each one matches where the course's own story is set (the narrator's company, or the city its case files name):
// phishing and finance: Mopani Agri, Polokwane. physical: Table Bay Seafoods, Cape Town Foreshore. passwords: Highveld Mutual, Johannesburg.
// mobile: staff commute from Soweto and bank in Rosebank. remote: the Cape Town laptop lockdown. web: the Karoo Logistics, Gqeberha case file.
// ai: Masakhane Construction, Pretoria (team day in Pretoria, bids in Limpopo). leaders: Ubuntu Life staff at their desks in Sandton.
// incident: Isiphepho Freight, Durban. Courses whose stories name no city keep a city that nothing in them contradicts.
export const COURSE_CITY = {
  phishing: 'polokwane', 'voice-sms': 'durban', passwords: 'johannesburg', ransomware: 'gqeberha', physical: 'capetown', remote: 'capetown',
  popia: 'bloemfontein', mobile: 'johannesburg', web: 'gqeberha', cloud: 'midrand', ai: 'pretoria', 'social-insider': 'eastlondon',
  leaders: 'sandton', finance: 'polokwane', engineering: 'pietermaritzburg', sales: 'richardsbay', marketing: 'mbombela', incident: 'durban'
};
export const cityName = id => ({ capetown: 'Cape Town', eastlondon: 'East London', richardsbay: "Richards Bay", pietermaritzburg: 'Pietermaritzburg' }[COURSE_CITY[id]] ||
  (COURSE_CITY[id] || 'johannesburg').replace(/^./, c => c.toUpperCase()));


// Simplified outline of South Africa (lon, lat), clockwise from the Orange River mouth. Stylised, not survey grade.
export const SA = [[16.45, -28.6], [17.4, -28.75], [18.2, -28.9], [19.0, -28.45], [19.9, -28.4], [20.0, -24.8], [20.7, -26.4], [21.7, -26.8], [22.6, -26.0],
  [23.5, -25.6], [24.4, -25.7], [25.6, -25.6], [26.5, -24.6], [27.0, -23.6], [28.2, -22.6], [29.4, -22.15], [30.3, -22.3], [31.3, -22.4], [31.55, -23.5],
  [31.95, -24.4], [32.0, -25.9], [32.15, -26.5], [32.9, -26.85], [32.6, -28.0], [32.35, -28.6], [32.05, -28.8], [31.4, -29.4], [31.02, -29.86],
  [30.4, -30.8], [29.5, -31.6], [28.7, -32.2], [27.9, -33.0], [26.9, -33.6], [25.6, -33.95], [24.9, -34.05], [23.4, -34.1], [22.1, -34.2], [21.0, -34.4],
  [20.0, -34.83], [19.4, -34.6], [18.8, -34.4], [18.47, -34.36], [18.42, -33.92], [18.1, -33.4], [17.9, -33.0], [18.2, -32.4], [17.9, -31.6],
  [17.3, -30.3], [16.9, -29.1]];
export const LESOTHO = [[27.0, -29.6], [27.5, -28.65], [28.6, -28.6], [29.45, -29.3], [29.1, -30.1], [28.3, -30.65], [27.4, -30.3]];

// Which province each city is in, and rough province outlines (lon, lat). Stylised and clipped to the country outline, not survey grade.
export const PROVINCE_OF = {
  johannesburg: 'Gauteng', sandton: 'Gauteng', pretoria: 'Gauteng', midrand: 'Gauteng', soweto: 'Gauteng',
  capetown: 'Western Cape', stellenbosch: 'Western Cape', george: 'Western Cape',
  durban: 'KwaZulu-Natal', richardsbay: 'KwaZulu-Natal', pietermaritzburg: 'KwaZulu-Natal',
  gqeberha: 'Eastern Cape', eastlondon: 'Eastern Cape', bloemfontein: 'Free State', polokwane: 'Limpopo', mbombela: 'Mpumalanga',
  kimberley: 'Northern Cape', upington: 'Northern Cape', rustenburg: 'North West'
};
export const provinceName = id => PROVINCE_OF[COURSE_CITY[id] || 'johannesburg'];
export const PROVINCES = {
  'Western Cape': { label: [19.6, -33.1], poly: [[16.0, -31.6], [19.0, -31.0], [20.0, -31.5], [21.5, -31.0], [23.2, -32.5], [23.2, -35.2], [16.0, -35.2]] },
  'Northern Cape': { label: [21.0, -28.8], poly: [[16.0, -28.0], [19.5, -23.5], [22.5, -24.7], [22.6, -26.9], [24.0, -27.0], [25.5, -27.7], [24.0, -28.5], [24.0, -29.5], [24.8, -30.3], [23.2, -32.5], [21.5, -31.0], [20.0, -31.5], [19.0, -31.0], [16.0, -31.6]] },
  'Eastern Cape': { label: [26.6, -32.4], poly: [[23.2, -32.5], [24.8, -30.3], [26.0, -30.5], [27.4, -30.3], [28.3, -30.65], [29.1, -30.1], [29.2, -30.0], [30.0, -31.2], [30.6, -31.4], [30.6, -32.5], [28.0, -33.6], [26.9, -34.4], [25.0, -34.4], [23.2, -35.2]] },
  'Free State': { label: [26.3, -28.6], poly: [[24.0, -28.5], [25.5, -27.7], [27.0, -27.6], [28.4, -26.9], [29.0, -27.0], [29.6, -27.2], [29.4, -28.6], [28.6, -28.6], [27.5, -28.65], [27.0, -29.6], [27.4, -30.3], [26.0, -30.5], [24.8, -30.3], [24.0, -29.5]] },
  'KwaZulu-Natal': { label: [30.7, -28.9], poly: [[29.4, -28.6], [29.6, -27.2], [32.3, -26.7], [33.2, -28.5], [33.2, -31.0], [30.6, -31.4], [30.0, -31.2], [29.2, -30.0], [29.1, -30.1], [28.6, -28.6]] },
  'North West': { label: [25.3, -26.0], poly: [[22.5, -24.7], [25.5, -24.2], [26.2, -24.5], [27.0, -25.0], [27.7, -25.2], [27.7, -26.6], [27.0, -27.6], [25.5, -27.7], [24.0, -27.0], [22.6, -26.9]] },
  Gauteng: { label: [28.25, -26.05], poly: [[27.7, -25.2], [28.9, -25.1], [28.9, -26.2], [28.4, -26.9], [27.7, -26.6]] },
  Mpumalanga: { label: [30.3, -25.9], poly: [[28.2, -24.9], [29.2, -24.6], [30.3, -24.0], [30.9, -24.1], [32.4, -24.3], [32.4, -27.0], [32.3, -26.7], [29.6, -27.2], [29.0, -27.0], [28.4, -26.9], [28.9, -26.2], [28.9, -25.1], [28.2, -25.0]] },
  Limpopo: { label: [28.9, -23.4], poly: [[25.0, -21.5], [32.6, -21.5], [32.4, -24.3], [30.9, -24.1], [30.3, -24.0], [29.2, -24.6], [28.2, -24.9], [28.9, -25.1], [27.7, -25.2], [27.0, -25.0], [26.2, -24.5], [25.5, -24.2], [22.5, -24.7], [22.5, -23.0]] }
};
