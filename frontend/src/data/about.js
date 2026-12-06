/**
 * Content of the About page (T20): the five team members with their project roles (from the A1
 * plan, with the team leader's 06/12 changes) and the credits, in Harvard style, for the data, models, libraries, fonts and standards
 * the app uses. Each credit says what it is used for. Entries shared with the A3 report keep the
 * report's wording and viewed dates.
 */
import huy from '../assets/team/huy.webp';
import kha from '../assets/team/kha.webp';
import khai from '../assets/team/khai.webp';
import phuc from '../assets/team/phuc.webp';
import thong from '../assets/team/thong.webp';

/** The team in the order of the A1 cover page; `photo` is each member's own profile picture. */
export const TEAM = [
  { name: 'Nguyễn Lâm Khải', role: 'Team leader; back-end lead; report integration and submission; meeting minutes', photo: khai },
  { name: 'Nguyễn Bảo Thiên Phúc', role: 'Risk, control and quality assurance', photo: phuc },
  { name: 'Đào Duy Kha', role: 'Requirements, scope and data and machine-learning lead', photo: kha },
  { name: 'Chung Hiến Thông', role: 'Planning and design; front-end and chart lead; traceability review', photo: thong },
  { name: 'Phan Quang Huy', role: 'Documentation support', photo: huy },
];

/** Viewed date of the entries added for this page. */
const VIEWED = 'viewed 5 December 2026';

/**
 * Credits by group. A reference reads `lead` + italic `italic` + `tail`, then the `url`;
 * `use` says what the app takes from it.
 */
export const CREDITS = [
  {
    id: 'data',
    title: 'Data and the scoring model',
    items: [
      {
        lead: "Jesus, S., Pombal, J., Alves, D., Cruz, A., Saleiro, P., Ribeiro, R.P., Gama, J. and Bizarro, P. (2022) 'Turning the tables: biased, imbalanced, dynamic tabular datasets for ML evaluation',",
        italic: 'Advances in Neural Information Processing Systems',
        tail: ', 35 (Datasets and Benchmarks Track), pp. 33563–33575, viewed 17 November 2026,',
        url: 'https://proceedings.neurips.cc/paper_files/paper/2022/hash/d9696563856bd350e4e7ac5e5812f23c-Abstract.html',
        use: 'The synthetic BAF Base data behind the model, the charts and the examples (CC BY-NC-SA 4.0).',
      },
      {
        lead: 'Feedzai (2022)',
        italic: 'Bank Account Fraud dataset suite (NeurIPS 2022)',
        tail: ', version 2, viewed 17 November 2026,',
        url: 'https://www.kaggle.com/datasets/sgpjesus/bank-account-fraud-dataset-neurips-2022',
        use: 'Where the BAF Base file was downloaded.',
      },
      {
        lead: "Prokhorenkova, L., Gusev, G., Vorobev, A., Dorogush, A.V. and Gulin, A. (2018) 'CatBoost: unbiased boosting with categorical features',",
        italic: 'Advances in Neural Information Processing Systems',
        tail: ', 31, viewed 17 November 2026,',
        url: 'https://arxiv.org/abs/1706.09516',
        use: 'The CatBoost model that gives every model score.',
      },
      {
        lead: "Lundberg, S.M. and Lee, S.-I. (2017) 'A unified approach to interpreting model predictions',",
        italic: 'Advances in Neural Information Processing Systems',
        tail: ', 30, pp. 4765–4774, viewed 17 November 2026,',
        url: 'https://papers.nips.cc/paper_files/paper/2017/hash/8a20a8621978632d76c43dfd28b67767-Abstract.html',
        use: 'SHAP values, which give the top factors behind a score.',
      },
      {
        lead: "Pedregosa, F., Varoquaux, G., Gramfort, A., Michel, V., Thirion, B., Grisel, O. et al. (2011) 'Scikit-learn: machine learning in Python',",
        italic: 'Journal of Machine Learning Research',
        tail: `, 12, pp. 2825–2830, ${VIEWED},`,
        url: 'https://jmlr.org/papers/v12/pedregosa11a.html',
        use: 'The pipeline that prepares the inputs for the model.',
      },
      {
        lead: "Harris, C.R., Millman, K.J., van der Walt, S.J., Gommers, R., Virtanen, P., Cournapeau, D. et al. (2020) 'Array programming with NumPy',",
        italic: 'Nature',
        tail: `, 585(7825), pp. 357–362, ${VIEWED},`,
        url: 'https://doi.org/10.1038/s41586-020-2649-2',
        use: 'Number arrays for scoring and the chart figures.',
      },
      {
        lead: "McKinney, W. (2010) 'Data structures for statistical computing in Python',",
        italic: 'Proceedings of the 9th Python in Science Conference',
        tail: `, pp. 56–61, ${VIEWED},`,
        url: 'https://doi.org/10.25080/Majora-92bf1922-00a',
        use: 'pandas, which turns an application into the model’s 60 features and reads uploaded tables.',
      },
      {
        lead: "Virtanen, P., Gommers, R., Oliphant, T.E., Haberland, M., Reddy, T., Cournapeau, D. et al. (2020) 'SciPy 1.0: fundamental algorithms for scientific computing in Python',",
        italic: 'Nature Methods',
        tail: `, 17(3), pp. 261–272, ${VIEWED},`,
        url: 'https://doi.org/10.1038/s41592-019-0686-2',
        use: 'Numerical routines the model libraries rely on.',
      },
      {
        lead: "Wilson, E.B. (1927) 'Probable inference, the law of succession, and statistical inference',",
        italic: 'Journal of the American Statistical Association',
        tail: `, 22(158), pp. 209–212, ${VIEWED},`,
        url: 'https://doi.org/10.1080/01621459.1927.10502953',
        use: 'The 95% intervals on the fraud rate by group chart.',
      },
      {
        lead: 'Joblib developers (n.d.)',
        italic: 'Joblib: running Python functions as pipeline jobs',
        tail: `, ${VIEWED},`,
        url: 'https://joblib.readthedocs.io/',
        use: 'Loads the saved model file once when the service starts.',
      },
    ],
  },
  {
    id: 'assistant',
    title: 'The assistant (FraudLM)',
    items: [
      {
        lead: 'Radford, A., Wu, J., Child, R., Luan, D., Amodei, D. and Sutskever, I. (2019)',
        italic: 'Language models are unsupervised multitask learners',
        tail: `. San Francisco: OpenAI, ${VIEWED},`,
        url: 'https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf',
        use: 'GPT-2, the base language model of the FraudLM assistant.',
      },
      {
        lead: 'OpenAI (2019)',
        italic: 'gpt2-xl',
        tail: `, Hugging Face model card, MIT licence, ${VIEWED},`,
        url: 'https://huggingface.co/openai-community/gpt2-xl',
        use: 'The GPT-2 XL weights the assistant downloads on first use.',
      },
      {
        lead: "Hu, E.J., Shen, Y., Wallis, P., Allen-Zhu, Z., Li, Y., Wang, S., Wang, L. and Chen, W. (2022) 'LoRA: low-rank adaptation of large language models',",
        italic: 'International Conference on Learning Representations',
        tail: `, ${VIEWED},`,
        url: 'https://arxiv.org/abs/2106.09685',
        use: 'The fine-tuning method of the FraudLM adapter.',
      },
      {
        lead: 'Raschka, S. (2024)',
        italic: 'Build a large language model (from scratch)',
        tail: `. Shelter Island, NY: Manning, code under the Apache-2.0 licence, ${VIEWED},`,
        url: 'https://github.com/rasbt/LLMs-from-scratch',
        use: 'The GPT-2 code and prompt layout the FraudLM engine follows.',
      },
      {
        lead: 'Taori, R., Gulrajani, I., Zhang, T., Dubois, Y., Li, X., Guestrin, C., Liang, P. and Hashimoto, T.B. (2023)',
        italic: 'Stanford Alpaca: an instruction-following LLaMA model',
        tail: `, GitHub repository, ${VIEWED},`,
        url: 'https://github.com/tatsu-lab/stanford_alpaca',
        use: 'The instruction and response layout of the prompts.',
      },
      {
        lead: 'COS30049.2-1 (2026)',
        italic: 'FraudLM v2, run xl_r16_v1',
        tail: `, GitHub release, ${VIEWED},`,
        url: 'https://github.com/HienThong-vie/fraudlm-v2/releases',
        use: 'The team’s own LoRA adapter that the assistant loads.',
      },
      {
        lead: "Paszke, A., Gross, S., Massa, F., Lerer, A., Bradbury, J., Chanan, G. et al. (2019) 'PyTorch: an imperative style, high-performance deep learning library',",
        italic: 'Advances in Neural Information Processing Systems',
        tail: `, 32, pp. 8024–8035, ${VIEWED},`,
        url: 'https://papers.nips.cc/paper_files/paper/2019/hash/bdbca288fee7f92f2bfa9f7012727740-Abstract.html',
        use: 'Runs the assistant’s language model on the CPU.',
      },
      {
        lead: 'OpenAI (n.d.)',
        italic: 'tiktoken',
        tail: `, GitHub repository, ${VIEWED},`,
        url: 'https://github.com/openai/tiktoken',
        use: 'The GPT-2 tokeniser.',
      },
      {
        lead: 'Hugging Face (n.d.)',
        italic: 'Safetensors',
        tail: `, ${VIEWED},`,
        url: 'https://huggingface.co/docs/safetensors',
        use: 'Reads the model weights file.',
      },
    ],
  },
  {
    id: 'backend',
    title: 'The service (back end)',
    items: [
      {
        lead: 'Ramírez, S. (n.d.)',
        italic: 'FastAPI',
        tail: ', viewed 17 November 2026,',
        url: 'https://fastapi.tiangolo.com/',
        use: 'The web API: every endpoint, its checks and its documentation page.',
      },
      {
        lead: 'Pydantic (n.d.)',
        italic: 'Pydantic validation documentation',
        tail: ', viewed 17 November 2026,',
        url: 'https://pydantic.dev/docs/validation/latest/get-started/',
        use: 'Checks every request field and shapes every response.',
      },
      {
        lead: 'Encode (n.d.)',
        italic: 'Uvicorn',
        tail: `, ${VIEWED},`,
        url: 'https://www.uvicorn.org/',
        use: 'Runs the API server.',
      },
      {
        lead: 'Artifex Software (n.d.)',
        italic: 'PyMuPDF documentation',
        tail: `, AGPL-3.0 licence, ${VIEWED},`,
        url: 'https://pymupdf.readthedocs.io/',
        use: 'Reads PDF files attached in the assistant.',
      },
      {
        lead: 'Gazoni, E. and Clark, C. (n.d.)',
        italic: 'openpyxl: a Python library to read/write Excel 2010 xlsx/xlsm files',
        tail: `, ${VIEWED},`,
        url: 'https://openpyxl.readthedocs.io/',
        use: 'Reads XLSX files for import and file analysis.',
      },
      {
        lead: 'Canny, S. (n.d.)',
        italic: 'python-docx and python-pptx',
        tail: `, ${VIEWED},`,
        url: 'https://python-docx.readthedocs.io/',
        use: 'Read DOCX and PPTX files attached in the assistant.',
      },
      {
        lead: 'Kludex (n.d.)',
        italic: 'python-multipart',
        tail: `, ${VIEWED},`,
        url: 'https://github.com/Kludex/python-multipart',
        use: 'Receives uploaded files.',
      },
      {
        lead: 'Heimes, C. (n.d.)',
        italic: 'defusedxml',
        tail: `, ${VIEWED},`,
        url: 'https://github.com/tiran/defusedxml',
        use: 'Guards the reading of uploaded workbooks.',
      },
      {
        lead: 'pytest-dev (n.d.)',
        italic: 'pytest documentation',
        tail: `, ${VIEWED},`,
        url: 'https://docs.pytest.org/',
        use: 'The back-end tests, with HTTPX (Encode, n.d.) as the test client.',
      },
    ],
  },
  {
    id: 'frontend',
    title: 'The website (front end)',
    items: [
      {
        lead: 'Meta Platforms (n.d.)',
        italic: 'React',
        tail: ', viewed 17 November 2026,',
        url: 'https://react.dev/',
        use: 'Builds every screen.',
      },
      {
        lead: 'Vite (n.d.)',
        italic: 'Getting started',
        tail: ', viewed 17 November 2026,',
        url: 'https://vite.dev/guide/',
        use: 'The development server and the production build.',
      },
      {
        lead: 'Shopify (n.d.)',
        italic: 'React Router',
        tail: `, ${VIEWED},`,
        url: 'https://reactrouter.com/',
        use: 'Moves between pages without a reload.',
      },
      {
        lead: 'Plotly (n.d.)',
        italic: 'Plotly JavaScript open source graphing library',
        tail: ', viewed 17 November 2026,',
        url: 'https://plotly.com/javascript/',
        use: 'The interactive charts, with react-plotly.js (Plotly, n.d.) to place them in React.',
      },
      {
        lead: 'Axios (n.d.)',
        italic: 'Axios: promise based HTTP client',
        tail: `, ${VIEWED},`,
        url: 'https://axios-http.com/',
        use: 'Every request from the website to the API.',
      },
      {
        lead: 'Tailwind Labs (n.d.)',
        italic: 'Tailwind CSS documentation',
        tail: ', viewed 18 November 2026,',
        url: 'https://tailwindcss.com/docs',
        use: 'Layout and styling, with clsx, tailwind-merge, class-variance-authority and tw-animate-css as helpers.',
      },
      {
        lead: 'shadcn/ui (n.d.)',
        italic: 'Introduction',
        tail: ', viewed 18 November 2026,',
        url: 'https://ui.shadcn.com/docs',
        use: 'The starting code of the buttons, fields, tables and drawers.',
      },
      {
        lead: 'Radix UI (n.d.)',
        italic: 'Radix primitives: introduction',
        tail: ', viewed 18 November 2026,',
        url: 'https://www.radix-ui.com/primitives/docs/overview/introduction',
        use: 'Accessible sliders, drawers, toggles and tooltips.',
      },
      {
        lead: 'Phosphor Icons (n.d.)',
        italic: 'Phosphor Icons',
        tail: `, MIT licence, ${VIEWED},`,
        url: 'https://phosphoricons.com/',
        use: 'Every icon in the app.',
      },
      {
        lead: 'Fuenzalida, R. and Egstad, J. (n.d.)',
        italic: 'Instrument Serif',
        tail: `, Google Fonts, SIL Open Font Licence, ${VIEWED},`,
        url: 'https://fonts.google.com/specimen/Instrument+Serif',
        use: 'The serif of the titles and headline figures.',
      },
      {
        lead: 'Vercel (n.d.)',
        italic: 'Geist font family',
        tail: `, SIL Open Font Licence, ${VIEWED},`,
        url: 'https://vercel.com/font',
        use: 'Geist for text and Geist Mono for figures, served through Fontsource (n.d.).',
      },
      {
        lead: 'Vitest (n.d.)',
        italic: 'Vitest',
        tail: `, ${VIEWED},`,
        url: 'https://vitest.dev/',
        use: 'The front-end tests, with Testing Library (n.d.), ESLint (n.d.), Playwright (Microsoft, n.d.) and axe-core (Deque Systems, n.d.) for browser and accessibility checks.',
      },
    ],
  },
  {
    id: 'standards',
    title: 'Standards and our earlier work',
    items: [
      {
        lead: 'W3C (2024)',
        italic: 'Web Content Accessibility Guidelines (WCAG) 2.2',
        tail: ', W3C Recommendation, 12 December 2024, viewed 17 November 2026,',
        url: 'https://www.w3.org/TR/WCAG22/',
        use: 'The contrast, keyboard and label rules the pages are checked against.',
      },
      {
        lead: 'COS30049.2-1 (2026)',
        italic: 'Assignment 2 report: Bank Account Opening Fraud Screening',
        tail: '. Unpublished group report, COS30049 Computing Technology Innovation Project, Swinburne University of Technology Vietnam, submitted 8 November 2026.',
        use: 'The model, its review thresholds and the test results shown in the app.',
      },
      {
        lead: 'COS30049.2-1 (2026)',
        italic: 'Comprehensive project management plan for the innovation project',
        tail: '. Unpublished group report, COS30049 Computing Technology Innovation Project, Swinburne University of Technology Vietnam, submitted 11 October 2026.',
        use: 'The requirements, screens and team roles of this app.',
      },
    ],
  },
];
