import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getPatientChat, getHospitalizationRisk } from '../api/hospitalApi';

const toReferral = (res) => ({
  summary: res?.summary || '',
  factors: (Array.isArray(res?.factors) ? res.factors : []).map((f) => ({
    key: f?.key || '',
    label: f?.label || '',
    status: f?.status || '',
    evidence: f?.evidence || '',
  })),
  questions: Object.values(res?.questions || {}),
  riskCount: res?.risk_count ?? 0,
  riskTotal: res?.factors?.length || 0,
  chartFound: res?.chart_found !== false,
});

export const fetchReferralRisk = createAsyncThunk(
  'chat/fetchReferralRisk',
  async (payload, thunkAPI) => {
    try {
      return await getHospitalizationRisk(payload);
    } catch (error) {
      const status = error.response?.status;
      return thunkAPI.rejectWithValue({
        message: status === 400
          ? 'Patient not found. Please select a patient again.'
          : 'Could not load summary. Please try again.',
        questions: error.response?.data?.questions,
      });
    }
  }
);

export const fetchPatientChat = createAsyncThunk(
  'chat/fetchPatientChat',
  async (patientData, thunkAPI) => {
    try {
      const response = await getPatientChat(patientData);
      return response;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.message);
    }
  }
);

const chatSlice = createSlice({
  name: 'askQ',
  initialState: {
    data: [],
    value:[],
    loading: false,
    error: null,
    isAskPending: false,
    mode: 'discharge',
    chatId: 0,
    initialData: null,
    initialPayload: null,
    referral: null,
  },
    reducers: {
        addQconversation: (state, action) => {
            state.value.push(...action.payload);
        },
        // addQPayload: (state, action) => {
        //     state.value.push(action.payload);
        // },
        clearChat: (state) => {
            state.value = [];
            state.chatId += 1;
            state.isAskPending = false;
        },
        setAskPending: (state, action) => {
            state.isAskPending = action.payload;
        },
        setMode: (state, action) => {
            state.mode = action.payload;
        },
        resetInitialChat: (state, action) => {
            state.initialData = null;
            state.initialPayload = action.payload || null;
        },
        restoreInitialChat: (state) => {
            state.data = state.initialData || [];
            state.value = [];
            state.chatId += 1;
            state.isAskPending = false;
            state.mode = 'discharge';
            state.referral = null;
            state.loading = false;
            state.error = null;
        }
    },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPatientChat.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.mode = 'discharge';
        state.referral = null;
      })
      .addCase(fetchPatientChat.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
        if (state.initialData === null) state.initialData = action.payload;
      })
      .addCase(fetchPatientChat.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchReferralRisk.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.mode = 'referral';
        state.referral = null;
      })
      .addCase(fetchReferralRisk.fulfilled, (state, action) => {
        if (state.mode !== 'referral') return;
        state.loading = false;
        state.referral = toReferral(action.payload);
      })
      .addCase(fetchReferralRisk.rejected, (state, action) => {
        if (state.mode !== 'referral') return;
        state.loading = false;
        state.referral = {
          ...toReferral({ questions: action.payload?.questions, chart_found: false }),
          error: action.payload?.message || 'Could not load summary. Please try again.',
        };
      });
  },
});
export const { clearChat,addQconversation, setAskPending, setMode, resetInitialChat, restoreInitialChat } = chatSlice.actions;
export default chatSlice.reducer;
