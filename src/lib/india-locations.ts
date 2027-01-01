import { REGIONS } from "./constants";

export interface IndiaStateEntry {
  state: string;
  type: "State" | "Union Territory";
  districts: readonly string[];
}

export const INDIA_STATES_AND_DISTRICTS: readonly IndiaStateEntry[] = [
  {
    "state": "Andaman and Nicobar Islands",
    "type": "Union Territory",
    "districts": [
      "Nicobar",
      "North and Middle Andaman",
      "South Andaman"
    ]
  },
  {
    "state": "Andhra Pradesh",
    "type": "State",
    "districts": [
      "Alluri Sitharama Raju",
      "Anakapalli",
      "Ananthapuramu",
      "Annamayya",
      "Bapatla",
      "Chittoor",
      "Dr. B.R. Ambedkar Konaseema",
      "East Godavari",
      "Eluru",
      "Guntur",
      "Kakinada",
      "Krishna",
      "Kurnool",
      "Markapuram",
      "NTR",
      "Nandyal",
      "Nellore",
      "Palnadu",
      "Parvathipuram Manyam",
      "Polavaram",
      "Prakasam",
      "Sri Sathya Sai",
      "Srikakulam",
      "Tirupati",
      "Visakhapatnam",
      "Vizianagaram",
      "West Godavari",
      "YSR Kadapa"
    ]
  },
  {
    "state": "Arunachal Pradesh",
    "type": "State",
    "districts": [
      "Anjaw",
      "Bichom",
      "Changlang",
      "East Kameng",
      "East Siang",
      "Kamle",
      "Keyi Panyor",
      "Kra Daadi",
      "Kurung Kumey",
      "Lepa Rada",
      "Lohit",
      "Longding",
      "Lower Dibang Valley",
      "Lower Siang",
      "Lower Subansiri",
      "Namsai",
      "Pakke-Kessang",
      "Papum Pare",
      "Shi Yomi",
      "Siang",
      "Tawang",
      "Tirap",
      "Upper Dibang Valley",
      "Upper Siang",
      "Upper Subansiri",
      "West Kameng",
      "West Siang"
    ]
  },
  {
    "state": "Assam",
    "type": "State",
    "districts": [
      "Bajali",
      "Baksa",
      "Barpeta",
      "Biswanath",
      "Bongaigaon",
      "Cachar",
      "Charaideo",
      "Chirang",
      "Darrang",
      "Dhemaji",
      "Dhubri",
      "Dibrugarh",
      "Dima Hasao",
      "Goalpara",
      "Golaghat",
      "Hailakandi",
      "Hojai",
      "Jorhat",
      "Kamrup",
      "Kamrup Metropolitan",
      "Karbi Anglong",
      "Karimganj",
      "Kokrajhar",
      "Lakhimpur",
      "Majuli",
      "Morigaon",
      "Nagaon",
      "Nalbari",
      "Sivasagar",
      "Sonitpur",
      "South Salmara-Mankachar",
      "Tamulpur",
      "Tinsukia",
      "Udalguri",
      "West Karbi Anglong"
    ]
  },
  {
    "state": "Bihar",
    "type": "State",
    "districts": [
      "Araria",
      "Arwal",
      "Aurangabad",
      "Banka",
      "Begusarai",
      "Bhagalpur",
      "Bhojpur",
      "Buxar",
      "Darbhanga",
      "East Champaran",
      "Gaya",
      "Gopalganj",
      "Jamui",
      "Jehanabad",
      "Kaimur",
      "Katihar",
      "Khagaria",
      "Kishanganj",
      "Lakhisarai",
      "Madhepura",
      "Madhubani",
      "Munger",
      "Muzaffarpur",
      "Nalanda",
      "Nawada",
      "Patna",
      "Purnia",
      "Rohtas",
      "Saharsa",
      "Samastipur",
      "Saran",
      "Sheikhpura",
      "Sheohar",
      "Sitamarhi",
      "Siwan",
      "Supaul",
      "Vaishali",
      "West Champaran"
    ]
  },
  {
    "state": "Chandigarh",
    "type": "Union Territory",
    "districts": [
      "Chandigarh"
    ]
  },
  {
    "state": "Chhattisgarh",
    "type": "State",
    "districts": [
      "Balod",
      "Baloda Bazar",
      "Balrampur-Ramanujganj",
      "Bastar",
      "Bemetara",
      "Bijapur",
      "Bilaspur",
      "Dantewada",
      "Dhamtari",
      "Durg",
      "Gariaband",
      "Gaurela-Pendra-Marwahi",
      "Janjgir-Champa",
      "Jashpur",
      "Kabirdham",
      "Kanker",
      "Khairagarh-Chhuikhadan-Gandai",
      "Kondagaon",
      "Korba",
      "Korea",
      "Mahasamund",
      "Manendragarh-Chirmiri-Bharatpur",
      "Mohla-Manpur-Ambagarh Chowki",
      "Mungeli",
      "Narayanpur",
      "Raigarh",
      "Raipur",
      "Rajnandgaon",
      "Sakti",
      "Sarangarh-Bilaigarh",
      "Sukma",
      "Surajpur",
      "Surguja"
    ]
  },
  {
    "state": "Dadra and Nagar Haveli and Daman and Diu",
    "type": "Union Territory",
    "districts": [
      "Dadra and Nagar Haveli",
      "Daman",
      "Diu"
    ]
  },
  {
    "state": "Delhi (NCT)",
    "type": "Union Territory",
    "districts": [
      "Central Delhi",
      "East Delhi",
      "New Delhi",
      "North Delhi",
      "North East Delhi",
      "North West Delhi",
      "Shahdara",
      "South Delhi",
      "South East Delhi",
      "South West Delhi",
      "West Delhi"
    ]
  },
  {
    "state": "Goa",
    "type": "State",
    "districts": [
      "Kushavati",
      "North Goa",
      "South Goa"
    ]
  },
  {
    "state": "Gujarat",
    "type": "State",
    "districts": [
      "Ahmedabad",
      "Amreli",
      "Anand",
      "Aravalli",
      "Banaskantha",
      "Bharuch",
      "Bhavnagar",
      "Botad",
      "Chhota Udaipur",
      "Dahod",
      "Dang",
      "Devbhumi Dwarka",
      "Gandhinagar",
      "Gir Somnath",
      "Jamnagar",
      "Junagadh",
      "Kheda",
      "Kutch",
      "Mahisagar",
      "Mehsana",
      "Morbi",
      "Narmada",
      "Navsari",
      "Panchmahal",
      "Patan",
      "Porbandar",
      "Rajkot",
      "Sabarkantha",
      "Surat",
      "Surendranagar",
      "Tapi",
      "Vadodara",
      "Valsad",
      "Vav-Tharad"
    ]
  },
  {
    "state": "Haryana",
    "type": "State",
    "districts": [
      "Ambala",
      "Bhiwani",
      "Charkhi Dadri",
      "Faridabad",
      "Fatehabad",
      "Gurugram",
      "Hansi",
      "Hisar",
      "Jhajjar",
      "Jind",
      "Kaithal",
      "Karnal",
      "Kurukshetra",
      "Mahendragarh",
      "Nuh",
      "Palwal",
      "Panchkula",
      "Panipat",
      "Rewari",
      "Rohtak",
      "Sirsa",
      "Sonipat",
      "Yamunanagar"
    ]
  },
  {
    "state": "Himachal Pradesh",
    "type": "State",
    "districts": [
      "Bilaspur",
      "Chamba",
      "Hamirpur",
      "Kangra",
      "Kinnaur",
      "Kullu",
      "Lahaul and Spiti",
      "Mandi",
      "Shimla",
      "Sirmaur",
      "Solan",
      "Una"
    ]
  },
  {
    "state": "Jammu and Kashmir",
    "type": "Union Territory",
    "districts": [
      "Anantnag",
      "Bandipore",
      "Baramulla",
      "Budgam",
      "Doda",
      "Ganderbal",
      "Jammu",
      "Kathua",
      "Kishtwar",
      "Kulgam",
      "Kupwara",
      "Poonch",
      "Pulwama",
      "Rajouri",
      "Ramban",
      "Reasi",
      "Samba",
      "Shopian",
      "Srinagar",
      "Udhampur"
    ]
  },
  {
    "state": "Jharkhand",
    "type": "State",
    "districts": [
      "Bokaro",
      "Chatra",
      "Deoghar",
      "Dhanbad",
      "Dumka",
      "East Singhbhum",
      "Garhwa",
      "Giridih",
      "Godda",
      "Gumla",
      "Hazaribag",
      "Jamtara",
      "Khunti",
      "Koderma",
      "Latehar",
      "Lohardaga",
      "Pakur",
      "Palamu",
      "Ramgarh",
      "Ranchi",
      "Sahibganj",
      "Seraikela-Kharsawan",
      "Simdega",
      "West Singhbhum"
    ]
  },
  {
    "state": "Karnataka",
    "type": "State",
    "districts": [
      "Bagalkot",
      "Ballari",
      "Bangalore Rural",
      "Bangalore Urban",
      "Belagavi",
      "Bengaluru South",
      "Bidar",
      "Bijapur",
      "Chamarajanagar",
      "Chikkaballapur",
      "Chikmagalur",
      "Chitradurga",
      "Dakshina Kannada",
      "Davanagere",
      "Dharwad",
      "Gadaga",
      "Hassan",
      "Haveri",
      "Kalaburagi",
      "Kodagu",
      "Kolar",
      "Koppal",
      "Mandya",
      "Mysore",
      "Raichur",
      "Shimoga",
      "Tumakuru",
      "Udupi",
      "Uttara Kannada",
      "Vijayanagara",
      "Yadgir"
    ]
  },
  {
    "state": "Kerala",
    "type": "State",
    "districts": [
      "Alappuzha",
      "Ernakulam",
      "Idukki",
      "Kannur",
      "Kasaragod",
      "Kollam",
      "Kottayam",
      "Kozhikode",
      "Malappuram",
      "Palakkad",
      "Pathanamthitta",
      "Thiruvananthapuram",
      "Thrissur",
      "Wayanad"
    ]
  },
  {
    "state": "Ladakh",
    "type": "Union Territory",
    "districts": [
      "Changthang",
      "Drass",
      "Kargil",
      "Leh",
      "Nubra",
      "Sankoo",
      "Sham",
      "Zanskar"
    ]
  },
  {
    "state": "Lakshadweep",
    "type": "Union Territory",
    "districts": [
      "Lakshadweep"
    ]
  },
  {
    "state": "Madhya Pradesh",
    "type": "State",
    "districts": [
      "Agar Malwa",
      "Alirajpur",
      "Anuppur",
      "Ashoknagar",
      "Balaghat",
      "Barwani",
      "Betul",
      "Bhind",
      "Bhopal",
      "Burhanpur",
      "Chhatarpur",
      "Chhindwara",
      "Damoh",
      "Datia",
      "Dewas",
      "Dhar",
      "Dindori",
      "Guna",
      "Gwalior",
      "Harda",
      "Hoshangabad",
      "Indore",
      "Jabalpur",
      "Jhabua",
      "Katni",
      "Khandwa",
      "Khargone",
      "Maihar",
      "Mandla",
      "Mandsaur",
      "Mauganj",
      "Morena",
      "Narsinghpur",
      "Neemuch",
      "Niwari",
      "Pandhurna",
      "Panna",
      "Raisen",
      "Rajgarh",
      "Ratlam",
      "Rewa",
      "Sagar",
      "Satna",
      "Sehore",
      "Seoni",
      "Shahdol",
      "Shajapur",
      "Sheopur",
      "Shivpuri",
      "Sidhi",
      "Singrauli",
      "Tikamgarh",
      "Ujjain",
      "Umaria",
      "Vidisha"
    ]
  },
  {
    "state": "Maharashtra",
    "type": "State",
    "districts": [
      "Ahmednagar",
      "Akola",
      "Amravati",
      "Aurangabad",
      "Beed",
      "Bhandara",
      "Buldhana",
      "Chandrapur",
      "Dhule",
      "Gadchiroli",
      "Gondia",
      "Hingoli",
      "Jalgaon",
      "Jalna",
      "Kolhapur",
      "Latur",
      "Mumbai City",
      "Mumbai Suburban",
      "Nagpur",
      "Nanded",
      "Nandurbar",
      "Nashik",
      "Osmanabad",
      "Palghar",
      "Parbhani",
      "Pune",
      "Raigad",
      "Ratnagiri",
      "Sangli",
      "Satara",
      "Sindhudurg",
      "Solapur",
      "Thane",
      "Wardha",
      "Washim",
      "Yavatmal"
    ]
  },
  {
    "state": "Manipur",
    "type": "State",
    "districts": [
      "Bishnupur",
      "Chandel",
      "Churachandpur",
      "Imphal East",
      "Imphal West",
      "Jiribam",
      "Kakching",
      "Kamjong",
      "Kangpokpi",
      "Noney",
      "Pherzawl",
      "Senapati",
      "Tamenglong",
      "Tengnoupal",
      "Thoubal",
      "Ukhrul"
    ]
  },
  {
    "state": "Meghalaya",
    "type": "State",
    "districts": [
      "East Garo Hills",
      "East Jaintia Hills",
      "East Khasi Hills",
      "Eastern West Khasi Hills",
      "North Garo Hills",
      "Ri Bhoi",
      "South Garo Hills",
      "South West Garo Hills",
      "South West Khasi Hills",
      "West Garo Hills",
      "West Jaintia Hills",
      "West Khasi Hills"
    ]
  },
  {
    "state": "Mizoram",
    "type": "State",
    "districts": [
      "Aizawl",
      "Champhai",
      "Hnahthial",
      "Khawzawl",
      "Kolasib",
      "Lawngtlai",
      "Lunglei",
      "Mamit",
      "Saiha",
      "Saitual",
      "Serchhip"
    ]
  },
  {
    "state": "Nagaland",
    "type": "State",
    "districts": [
      "Chümoukedima",
      "Dimapur",
      "Kiphire",
      "Kohima",
      "Longleng",
      "Mokokchung",
      "Mon",
      "Niuland",
      "Noklak",
      "Peren",
      "Phek",
      "Shamator",
      "Tseminyü",
      "Tuensang",
      "Wokha",
      "Zunheboto"
    ]
  },
  {
    "state": "Odisha",
    "type": "State",
    "districts": [
      "Angul",
      "Balangir",
      "Balasore",
      "Bargarh",
      "Bhadrak",
      "Boudh",
      "Cuttack",
      "Debagarh",
      "Dhenkanal",
      "Gajapati",
      "Ganjam",
      "Jagatsinghpur",
      "Jajpur",
      "Jharsuguda",
      "Kalahandi",
      "Kandhamal",
      "Kendrapara",
      "Kendujhar",
      "Khordha",
      "Koraput",
      "Malkangiri",
      "Mayurbhanj",
      "Nabarangpur",
      "Nayagarh",
      "Nuapada",
      "Puri",
      "Rayagada",
      "Sambalpur",
      "Subarnapur",
      "Sundargarh"
    ]
  },
  {
    "state": "Puducherry",
    "type": "Union Territory",
    "districts": [
      "Karaikal",
      "Mahé",
      "Puducherry",
      "Yanam"
    ]
  },
  {
    "state": "Punjab",
    "type": "State",
    "districts": [
      "Amritsar",
      "Barnala",
      "Bathinda",
      "Faridkot",
      "Fatehgarh Sahib",
      "Fazilka",
      "Firozpur",
      "Gurdaspur",
      "Hoshiarpur",
      "Jalandhar",
      "Kapurthala",
      "Ludhiana",
      "Malerkotla",
      "Mansa",
      "Moga",
      "Pathankot",
      "Patiala",
      "Rupnagar",
      "Sahibzada Ajit Singh Nagar",
      "Sangrur",
      "Shahid Bhagat Singh Nagar",
      "Sri Muktsar Sahib",
      "Tarn Taran"
    ]
  },
  {
    "state": "Rajasthan",
    "type": "State",
    "districts": [
      "Ajmer",
      "Alwar",
      "Balotra",
      "Banswara",
      "Baran",
      "Barmer",
      "Beawar",
      "Bharatpur",
      "Bhilwara",
      "Bikaner",
      "Bundi",
      "Chittorgarh",
      "Churu",
      "Dausa",
      "Deeg",
      "Dholpur",
      "Didwana Kuchaman",
      "Dungarpur",
      "Hanumangarh",
      "Jaipur",
      "Jaisalmer",
      "Jalore",
      "Jhalawar",
      "Jhunjhunu",
      "Jodhpur",
      "Karauli",
      "Khairthal-Tijara",
      "Kota",
      "Kotputli-Behror",
      "Nagaur",
      "Pali",
      "Phalodi",
      "Pratapgarh",
      "Rajsamand",
      "Salumbar",
      "Sawai Madhopur",
      "Sikar",
      "Sirohi",
      "Sri Ganganagar",
      "Tonk",
      "Udaipur"
    ]
  },
  {
    "state": "Sikkim",
    "type": "State",
    "districts": [
      "Gangtok",
      "Gyalshing",
      "Mangan",
      "Namchi",
      "Pakyong",
      "Soreng"
    ]
  },
  {
    "state": "Tamil Nadu",
    "type": "State",
    "districts": [
      "Ariyalur",
      "Chengalpattu",
      "Chennai",
      "Coimbatore",
      "Cuddalore",
      "Dharmapuri",
      "Dindigul",
      "Erode",
      "Kallakurichi",
      "Kanchipuram",
      "Kanyakumari",
      "Karur",
      "Krishnagiri",
      "Madurai",
      "Mayiladuthurai",
      "Nagapattinam",
      "Namakkal",
      "Nilgiris",
      "Perambalur",
      "Pudukkottai",
      "Ramanathapuram",
      "Ranipet",
      "Salem",
      "Sivaganga",
      "Tenkasi",
      "Thanjavur",
      "Theni",
      "Thoothukudi",
      "Tiruchirappalli",
      "Tirunelveli",
      "Tirupattur",
      "Tiruppur",
      "Tiruvallur",
      "Tiruvannamalai",
      "Tiruvarur",
      "Vellore",
      "Viluppuram",
      "Virudhunagar"
    ]
  },
  {
    "state": "Telangana",
    "type": "State",
    "districts": [
      "Adilabad",
      "Bhadradri Kothagudem",
      "Hanamkonda",
      "Hyderabad",
      "Jagtial",
      "Jangaon",
      "Jayashankar Bhupalpally",
      "Jogulamba Gadwal",
      "Kamareddy",
      "Karimnagar",
      "Khammam",
      "Kumuram Bheem Asifabad",
      "Mahabubabad",
      "Mahbubnagar",
      "Mancherial",
      "Medak",
      "Medchal–Malkajgiri",
      "Mulugu",
      "Nagarkurnool",
      "Nalgonda",
      "Narayanpet",
      "Nirmal",
      "Nizamabad",
      "Peddapalli",
      "Rajanna Sircilla",
      "Ranga Reddy",
      "Sangareddy",
      "Siddipet",
      "Suryapet",
      "Vikarabad",
      "Wanaparthy",
      "Warangal",
      "Yadadri Bhuvanagiri"
    ]
  },
  {
    "state": "Tripura",
    "type": "State",
    "districts": [
      "Dhalai",
      "Gomati",
      "Khowai",
      "North Tripura",
      "Sepahijala",
      "South Tripura",
      "Unakoti",
      "West Tripura"
    ]
  },
  {
    "state": "Uttar Pradesh",
    "type": "State",
    "districts": [
      "Agra",
      "Aligarh",
      "Ambedkar Nagar",
      "Amethi",
      "Amroha",
      "Auraiya",
      "Ayodhya",
      "Azamgarh",
      "Bagpat",
      "Bahraich",
      "Ballia",
      "Balrampur",
      "Banda",
      "Barabanki",
      "Bareilly",
      "Basti",
      "Bhadohi",
      "Bijnor",
      "Budaun",
      "Bulandshahr",
      "Chandauli",
      "Chitrakoot",
      "Deoria",
      "Etah",
      "Etawah",
      "Farrukhabad",
      "Fatehpur",
      "Firozabad",
      "Gautam Buddha Nagar",
      "Ghaziabad",
      "Ghazipur",
      "Gonda",
      "Gorakhpur",
      "Hamirpur",
      "Hapur",
      "Hardoi",
      "Hathras",
      "Jalaun",
      "Jaunpur",
      "Jhansi",
      "Kannauj",
      "Kanpur Dehat",
      "Kanpur Nagar",
      "Kasganj",
      "Kaushambi",
      "Kushinagar",
      "Lakhimpur Kheri",
      "Lalitpur",
      "Lucknow",
      "Maharajganj",
      "Mahoba",
      "Mainpuri",
      "Mathura",
      "Mau",
      "Meerut",
      "Mirzapur",
      "Moradabad",
      "Muzaffarnagar",
      "Pilibhit",
      "Pratapgarh",
      "Prayagraj",
      "Raebareli",
      "Rampur",
      "Saharanpur",
      "Sambhal",
      "Sant Kabir Nagar",
      "Shahjahanpur",
      "Shamli",
      "Shravasti",
      "Siddharthnagar",
      "Sitapur",
      "Sonbhadra",
      "Sultanpur",
      "Unnao",
      "Varanasi"
    ]
  },
  {
    "state": "Uttarakhand",
    "type": "State",
    "districts": [
      "Almora",
      "Bageshwar",
      "Chamoli",
      "Champawat",
      "Dehradun",
      "Haridwar",
      "Nainital",
      "Pauri Garhwal",
      "Pithoragarh",
      "Rudraprayag",
      "Tehri Garhwal",
      "Udham Singh Nagar",
      "Uttarkashi"
    ]
  },
  {
    "state": "West Bengal",
    "type": "State",
    "districts": [
      "Alipurduar",
      "Bankura",
      "Birbhum",
      "Cooch Behar",
      "Dakshin Dinajpur",
      "Darjeeling",
      "Hooghly",
      "Howrah",
      "Jalpaiguri",
      "Jhargram",
      "Kalimpong",
      "Kolkata",
      "Maldah",
      "Murshidabad",
      "Nadia",
      "North 24 Parganas",
      "Paschim Bardhaman",
      "Paschim Medinipur",
      "Purba Bardhaman",
      "Purba Medinipur",
      "Purulia",
      "South 24 Parganas",
      "Uttar Dinajpur"
    ]
  }
] as const;

export const INDIAN_STATES: readonly string[] = INDIA_STATES_AND_DISTRICTS.map((s) => s.state);

export const DEFAULT_INDIA_STATE = "Maharashtra";
export const DEFAULT_INDIA_DISTRICT = "Mumbai Suburban";
export const DEFAULT_REGION = `${DEFAULT_INDIA_DISTRICT}, ${DEFAULT_INDIA_STATE}`;

const STATE_DISTRICT_MAP = new Map<string, readonly string[]>(
  INDIA_STATES_AND_DISTRICTS.map((entry) => [entry.state, entry.districts])
);

const LEGACY_REGION_DEFAULTS: Record<string, { state: string; district: string }> = {
  "Mumbai & Maharashtra": { state: "Maharashtra", district: "Mumbai Suburban" },
  "Bengaluru & Karnataka": { state: "Karnataka", district: "Bangalore Urban" },
  "Kolkata & West Bengal": { state: "West Bengal", district: "Kolkata" },
  "Delhi NCR": { state: "Delhi (NCT)", district: "New Delhi" },
  Goa: { state: "Goa", district: "North Goa" },
  Kerala: { state: "Kerala", district: "Ernakulam" },
  "North East India": { state: "Assam", district: "Kamrup Metropolitan" },
  Odisha: { state: "Odisha", district: "Khordha" },
  "Punjab & Chandigarh": { state: "Punjab", district: "Ludhiana" },
  "Tamil Nadu": { state: "Tamil Nadu", district: "Chennai" },
};

export function getDistrictsForState(state: string): readonly string[] {
  return STATE_DISTRICT_MAP.get(state) ?? [];
}

export function formatRegion(district: string, state: string): string {
  return `${district}, ${state}`;
}

export function parseRegion(region: string | null | undefined): {
  state: string;
  district: string;
} {
  if (!region) {
    return { state: DEFAULT_INDIA_STATE, district: DEFAULT_INDIA_DISTRICT };
  }

  const legacy = LEGACY_REGION_DEFAULTS[region];
  if (legacy) return legacy;

  const commaIdx = region.lastIndexOf(", ");
  if (commaIdx > 0) {
    const district = region.slice(0, commaIdx).trim();
    const state = region.slice(commaIdx + 2).trim();
    const validDistricts = STATE_DISTRICT_MAP.get(state);
    if (validDistricts && validDistricts.includes(district)) {
      return { state, district };
    }
  }

  // Fallback if value matches a state name directly
  const stateDistricts = STATE_DISTRICT_MAP.get(region.trim());
  const firstDistrict = stateDistricts?.[0];
  if (firstDistrict) {
    return { state: region.trim(), district: firstDistrict };
  }

  return { state: DEFAULT_INDIA_STATE, district: DEFAULT_INDIA_DISTRICT };
}

export function isValidIndianRegion(value: string): boolean {
  if ((REGIONS as readonly string[]).includes(value)) {
    return true;
  }
  const commaIdx = value.lastIndexOf(", ");
  if (commaIdx <= 0) return false;
  const district = value.slice(0, commaIdx).trim();
  const state = value.slice(commaIdx + 2).trim();
  const districts = STATE_DISTRICT_MAP.get(state);
  return Boolean(districts && districts.includes(district));
}

export function matchesRegionFilter(
  storedRegion: string,
  filterState?: string,
  filterDistrict?: string
): boolean {
  if (!filterState && !filterDistrict) return true;
  const parsed = parseRegion(storedRegion);
  if (filterState && parsed.state !== filterState) {
    return false;
  }
  if (filterDistrict && parsed.district !== filterDistrict) {
    return false;
  }
  return true;
}
