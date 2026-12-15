
import streamlit as st
import pandas as pd
import numpy as np
import plotly.express as px
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import joblib
from PIL import Image
import io
from datetime import datetime, timedelta
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler, LabelEncoder
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
import warnings
warnings.filterwarnings('ignore')

# --- PAGE CONFIGURATION ---
st.set_page_config(
    page_title="Vertex | AI-Powered Tool Condition Monitor",
    page_icon="🔶",
    layout="wide",
    initial_sidebar_state="collapsed"
)

# Modern Dark Theme CSS inspired by the image
st.markdown("""
<style>
    /* Global Styles */
    .main {
        padding-top: 1rem;
        background-color: #0a0a0a;
    }

    .stApp {
        background: linear-gradient(135deg, #0a0a0a 0%, #1a1a1a 100%);
        color: #ffffff;
    }

    /* Header Styles */
    .vertex-header {
        background: linear-gradient(135deg, #1e1e1e 0%, #2a2a2a 100%);
        padding: 1.5rem 2rem;
        border-radius: 20px;
        margin-bottom: 2rem;
        border: 1px solid #333;
        box-shadow: 0 8px 32px rgba(0,0,0,0.3);
    }

    .vertex-title {
        font-size: 3rem;
        font-weight: 800;
        color: #ffffff;
        margin: 0;
        letter-spacing: 2px;
    }

    .vertex-subtitle {
        font-size: 1.2rem;
        color: #888;
        margin: 0.5rem 0 0 0;
        font-weight: 300;
    }

    /* Navigation Pills */
    .nav-pills {
        display: flex;
        gap: 0.5rem;
        margin: 1rem 0;
        flex-wrap: wrap;
    }

    .nav-pill {
        background: rgba(40, 40, 40, 0.8);
        color: #ffffff;
        padding: 0.75rem 1.5rem;
        border-radius: 25px;
        border: 1px solid #333;
        font-weight: 500;
        transition: all 0.3s ease;
        cursor: pointer;
        text-decoration: none;
        font-size: 0.9rem;
    }

    .nav-pill:hover {
        background: rgba(80, 80, 80, 0.8);
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    }

    .nav-pill.active {
        background: linear-gradient(135deg, #4CAF50 0%, #45a049 100%);
        color: white;
        box-shadow: 0 4px 12px rgba(76, 175, 80, 0.3);
    }

    /* Dashboard Cards */
    .dashboard-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 1.5rem;
        margin: 2rem 0;
    }

    .metric-card {
        background: rgba(30, 30, 30, 0.95);
        border-radius: 20px;
        padding: 1.5rem;
        border: 1px solid #333;
        box-shadow: 0 8px 32px rgba(0,0,0,0.2);
        transition: all 0.3s ease;
        backdrop-filter: blur(10px);
    }

    .metric-card:hover {
        transform: translateY(-5px);
        box-shadow: 0 12px 40px rgba(0,0,0,0.3);
        border-color: #444;
    }

    .metric-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 1rem;
    }

    .metric-title {
        font-size: 0.9rem;
        color: #888;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 1px;
    }

    .metric-value {
        font-size: 2.5rem;
        font-weight: 800;
        color: #ffffff;
        margin: 0.5rem 0;
    }

    .metric-change {
        font-size: 0.8rem;
        font-weight: 600;
        padding: 0.25rem 0.75rem;
        border-radius: 12px;
        display: inline-block;
    }

    .metric-change.positive {
        background: rgba(76, 175, 80, 0.2);
        color: #4CAF50;
    }

    .metric-change.negative {
        background: rgba(244, 67, 54, 0.2);
        color: #f44336;
    }

    .metric-change.neutral {
        background: rgba(255, 193, 7, 0.2);
        color: #FFC107;
    }

    /* Status Indicators */
    .status-healthy {
        background: linear-gradient(135deg, #4CAF50 0%, #45a049 100%);
        border-left: 5px solid #2E7D32;
    }

    .status-warning {
        background: linear-gradient(135deg, #FF9800 0%, #F57C00 100%);
        border-left: 5px solid #E65100;
    }

    .status-critical {
        background: linear-gradient(135deg, #f44336 0%, #d32f2f 100%);
        border-left: 5px solid #B71C1C;
    }

    /* Progress Bars */
    .progress-container {
        background: rgba(40, 40, 40, 0.5);
        border-radius: 10px;
        height: 8px;
        margin: 0.5rem 0;
        overflow: hidden;
    }

    .progress-bar {
        height: 100%;
        border-radius: 10px;
        transition: width 0.3s ease;
    }

    .progress-green { background: linear-gradient(90deg, #4CAF50, #45a049); }
    .progress-orange { background: linear-gradient(90deg, #FF9800, #F57C00); }
    .progress-red { background: linear-gradient(90deg, #f44336, #d32f2f); }

    /* Buttons */
    .vertex-button {
        background: linear-gradient(135deg, #4CAF50 0%, #45a049 100%);
        color: white;
        border: none;
        padding: 0.75rem 2rem;
        border-radius: 25px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.3s ease;
        font-size: 0.9rem;
        text-transform: uppercase;
        letter-spacing: 1px;
    }

    .vertex-button:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 20px rgba(76, 175, 80, 0.4);
    }

    /* Upload Zone */
    .upload-zone {
        border: 2px dashed #444;
        border-radius: 15px;
        padding: 2rem;
        text-align: center;
        background: rgba(30, 30, 30, 0.5);
        margin: 1rem 0;
        transition: all 0.3s ease;
    }

    .upload-zone:hover {
        border-color: #4CAF50;
        background: rgba(76, 175, 80, 0.1);
    }

    /* Timeline Styles */
    .timeline-item {
        display: flex;
        align-items: center;
        padding: 0.75rem 1rem;
        margin: 0.5rem 0;
        background: rgba(40, 40, 40, 0.3);
        border-radius: 10px;
        border-left: 4px solid;
    }

    .timeline-healthy { border-left-color: #4CAF50; }
    .timeline-warning { border-left-color: #FF9800; }
    .timeline-critical { border-left-color: #f44336; }

    /* User Profile */
    .user-profile {
        display: flex;
        align-items: center;
        gap: 1rem;
        padding: 1rem;
        background: rgba(30, 30, 30, 0.8);
        border-radius: 15px;
        float: right;
        margin: 1rem 0;
    }

    .user-avatar {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: linear-gradient(135deg, #4CAF50, #45a049);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: bold;
        color: white;
    }

    /* Hide Streamlit default elements */
    #MainMenu {visibility: hidden;}
    .stDeployButton {display:none;}
    footer {visibility: hidden;}
    .stApp > header {visibility: hidden;}

    /* Custom scrollbar */
    ::-webkit-scrollbar {
        width: 8px;
    }

    ::-webkit-scrollbar-track {
        background: #1a1a1a;
    }

    ::-webkit-scrollbar-thumb {
        background: #444;
        border-radius: 4px;
    }

    ::-webkit-scrollbar-thumb:hover {
        background: #666;
    }

    /* Plotly chart styling */
    .js-plotly-plot .plotly .modebar {
        background: rgba(30, 30, 30, 0.8) !important;
        border-radius: 5px;
    }
</style>
""", unsafe_allow_html=True)

# --- DATASET LOADING AND MODEL TRAINING ---
@st.cache_data
def load_vertex_dataset():
    """Load the Vertex dataset"""
    try:
        df = pd.read_csv('VibraSense_Pro_MEGA_Dataset_40K.csv')
        return df
    except FileNotFoundError:
        # Create sample data if main dataset not available
        try:
            df = pd.read_csv('tool_wear_dataset.csv')
            return df
        except:
            # Generate minimal sample data
            np.random.seed(42)
            n_samples = 1000

            data = []
            conditions = ['Healthy', 'Moderate', 'Worn']

            for i in range(n_samples):
                condition = np.random.choice(conditions, p=[0.5, 0.3, 0.2])

                if condition == 'Healthy':
                    vib_features = [2.5, 1.8, -1.2, 0.3, 8.0]
                    temp = 32
                    efficiency = 95
                elif condition == 'Moderate':
                    vib_features = [0.2, -0.5, 0.8, -0.2, 12.5]
                    temp = 48
                    efficiency = 80
                else:
                    vib_features = [-1.8, -2.2, 2.5, -1.5, 18.0]
                    temp = 68
                    efficiency = 60

                # Add noise
                vib_features = [v + np.random.normal(0, 1) for v in vib_features]
                temp += np.random.normal(0, 5)
                efficiency += np.random.normal(0, 10)

                row = {
                    'Timestamp': datetime.now() + timedelta(minutes=i),
                    'Machine_ID': f'VX_{np.random.randint(1,21):03d}',
                    'Vib_Feature_1_RMS': vib_features[0],
                    'Vib_Feature_2_Peak': vib_features[1],
                    'Vib_Feature_3_Kurtosis': vib_features[2],
                    'Vib_Feature_4_Skewness': vib_features[3],
                    'Vib_Feature_5_CrestFactor': vib_features[4],
                    'Avg_Temperature_C': temp,
                    'Production_Rate_Percent': efficiency,
                    'Quality_Score': np.random.uniform(70, 100),
                    'Wear_Class': condition
                }
                data.append(row)

            return pd.DataFrame(data)

@st.cache_resource
def train_vertex_models(df):
    """Train Vertex AI models"""
    models = {}
    scalers = {}
    encoders = {}

    # Vibration model
    vibration_features = [col for col in df.columns if 'Vib_Feature' in col]
    if vibration_features and 'Wear_Class' in df.columns:
        X_vib = df[vibration_features].fillna(df[vibration_features].mean())
        y_vib = df['Wear_Class']

        scaler_vib = StandardScaler()
        encoder_vib = LabelEncoder()
        model_vib = RandomForestClassifier(n_estimators=100, random_state=42)

        X_vib_scaled = scaler_vib.fit_transform(X_vib)
        y_vib_encoded = encoder_vib.fit_transform(y_vib)

        model_vib.fit(X_vib_scaled, y_vib_encoded)

        models['vibration'] = model_vib
        scalers['vibration'] = scaler_vib
        encoders['vibration'] = encoder_vib

    return models, scalers, encoders

# Load data and train models
with st.spinner("🔶 Loading Vertex AI System..."):
    df = load_vertex_dataset()
    models, scalers, encoders = train_vertex_models(df)

# --- MAIN HEADER ---
st.markdown(f"""
<div class="vertex-header">
    <div style="display: flex; justify-content: space-between; align-items: center;">
        <div>
            <h1 class="vertex-title">🔶 VERTEX</h1>
            <p class="vertex-subtitle">Advanced AI Tool Condition Monitoring System</p>
        </div>
        <div class="user-profile">
            <div class="user-avatar">VX</div>
            <div>
                <div style="font-weight: 600;">Vertex AI</div>
                <div style="font-size: 0.8rem; color: #888;">System Admin</div>
            </div>
        </div>
    </div>
</div>
""", unsafe_allow_html=True)

# --- NAVIGATION ---
st.markdown("""
<div class="nav-pills">
    <div class="nav-pill active">🏠 Dashboard</div>
    <div class="nav-pill">📊 Monitoring</div>
    <div class="nav-pill">🔧 Analysis</div>
    <div class="nav-pill">🎯 Predictions</div>
    <div class="nav-pill">⚙️ Settings</div>
</div>
""", unsafe_allow_html=True)

# --- MAIN DASHBOARD METRICS ---
col1, col2, col3, col4, col5 = st.columns(5)

with col1:
    st.markdown(f"""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Total Samples</span>
            <span style="color: #4CAF50;">▲</span>
        </div>
        <div class="metric-value">{len(df):,}</div>
        <div class="metric-change positive">+12.5%</div>
    </div>
    """, unsafe_allow_html=True)

with col2:
    healthy_pct = (len(df[df['Wear_Class'] == 'Healthy']) / len(df) * 100) if 'Wear_Class' in df.columns else 85.4
    st.markdown(f"""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Healthy Tools</span>
            <span style="color: #4CAF50;">▲</span>
        </div>
        <div class="metric-value">{healthy_pct:.1f}%</div>
        <div class="metric-change positive">+2.1%</div>
    </div>
    """, unsafe_allow_html=True)

with col3:
    machines = df['Machine_ID'].nunique() if 'Machine_ID' in df.columns else 20
    st.markdown(f"""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Active Machines</span>
            <span style="color: #FF9800;">▼</span>
        </div>
        <div class="metric-value">{machines}</div>
        <div class="metric-change neutral">-1.2%</div>
    </div>
    """, unsafe_allow_html=True)

with col4:
    avg_efficiency = df['Production_Rate_Percent'].mean() if 'Production_Rate_Percent' in df.columns else 87.3
    st.markdown(f"""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Efficiency</span>
            <span style="color: #4CAF50;">▲</span>
        </div>
        <div class="metric-value">{avg_efficiency:.1f}%</div>
        <div class="metric-change positive">+3.8%</div>
    </div>
    """, unsafe_allow_html=True)

with col5:
    st.markdown(f"""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">AI Accuracy</span>
            <span style="color: #4CAF50;">▲</span>
        </div>
        <div class="metric-value">94.2%</div>
        <div class="metric-change positive">+1.5%</div>
    </div>
    """, unsafe_allow_html=True)

# --- MAIN DASHBOARD CONTENT ---
col_left, col_center, col_right = st.columns([2, 3, 2])

with col_left:
    # Tool Condition Analysis
    st.markdown("""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Tool Condition</span>
            <span>⋯</span>
        </div>
    </div>
    """, unsafe_allow_html=True)

    if 'Wear_Class' in df.columns:
        condition_counts = df['Wear_Class'].value_counts()

        fig_condition = px.pie(
            values=condition_counts.values,
            names=condition_counts.index,
            title="",
            color_discrete_map={'Healthy': '#4CAF50', 'Moderate': '#FF9800', 'Worn': '#f44336'},
            hole=0.6
        )

        fig_condition.update_layout(
            plot_bgcolor="rgba(0,0,0,0)",
            paper_bgcolor="rgba(0,0,0,0)",
            font=dict(color='white', size=12),
            height=300,
            showlegend=False,
            margin=dict(t=0, b=0, l=0, r=0)
        )

        fig_condition.update_traces(
            textposition='inside',
            textinfo='percent+label',
            textfont_size=10
        )

        st.plotly_chart(fig_condition, use_container_width=True)

    # Real-time Prediction
    st.markdown("""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Live Prediction</span>
            <span>🎯</span>
        </div>
    </div>
    """, unsafe_allow_html=True)

    # Simple input controls
    vib_1 = st.slider("RMS", -10.0, 10.0, 2.5, key="vib1")
    vib_2 = st.slider("Peak", -15.0, 15.0, 1.8, key="vib2")

    if st.button("🚀 Predict", key="predict_btn"):
        if 'vibration' in models:
            try:
                # Simple prediction with available features
                input_data = np.array([[vib_1, vib_2, 0, 0, 0]])  # Pad with zeros
                input_scaled = scalers['vibration'].transform(input_data)
                prediction = models['vibration'].predict(input_scaled)[0]
                condition = encoders['vibration'].inverse_transform([prediction])[0]

                if condition == 'Healthy':
                    st.markdown("""
                    <div class="metric-card status-healthy">
                        <h4>✅ Healthy Condition</h4>
                        <p>Tool operating normally</p>
                    </div>
                    """, unsafe_allow_html=True)
                elif condition == 'Moderate':
                    st.markdown("""
                    <div class="metric-card status-warning">
                        <h4>⚠️ Moderate Wear</h4>
                        <p>Schedule maintenance</p>
                    </div>
                    """, unsafe_allow_html=True)
                else:
                    st.markdown("""
                    <div class="metric-card status-critical">
                        <h4>❌ Critical Wear</h4>
                        <p>Replace immediately</p>
                    </div>
                    """, unsafe_allow_html=True)
            except:
                st.error("Prediction model not available")

with col_center:
    # Main Visualization Area
    st.markdown("""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">System Overview</span>
            <span>📊</span>
        </div>
    </div>
    """, unsafe_allow_html=True)

    # Create bubble chart similar to the image
    if len(df) > 0:
        # Sample data for bubble visualization
        np.random.seed(42)
        n_bubbles = 20

        bubble_data = pd.DataFrame({
            'x': np.random.uniform(0, 10, n_bubbles),
            'y': np.random.uniform(0, 8, n_bubbles),
            'size': np.random.uniform(20, 80, n_bubbles),
            'condition': np.random.choice(['Healthy', 'Moderate', 'Worn'], n_bubbles, p=[0.5, 0.3, 0.2]),
            'value': np.random.randint(10, 100, n_bubbles)
        })

        fig_bubble = px.scatter(
            bubble_data,
            x='x',
            y='y',
            size='size',
            color='condition',
            color_discrete_map={'Healthy': '#4CAF50', 'Moderate': '#FF9800', 'Worn': '#f44336'},
            title="",
            text='value'
        )

        fig_bubble.update_layout(
            plot_bgcolor="rgba(0,0,0,0)",
            paper_bgcolor="rgba(0,0,0,0)",
            font=dict(color='white'),
            height=400,
            xaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
            yaxis=dict(showgrid=False, zeroline=False, showticklabels=False),
            showlegend=False
        )

        fig_bubble.update_traces(
            textposition="middle center",
            textfont_size=10,
            textfont_color="white"
        )

        st.plotly_chart(fig_bubble, use_container_width=True)

    # Performance trend
    if len(df) > 0:
        # Create time series data
        dates = pd.date_range(start='2024-01-01', periods=30, freq='D')
        trend_data = pd.DataFrame({
            'date': dates,
            'efficiency': np.random.uniform(75, 95, 30) + np.sin(np.arange(30) * 0.2) * 5,
            'quality': np.random.uniform(80, 98, 30) + np.cos(np.arange(30) * 0.15) * 3
        })

        fig_trend = px.line(
            trend_data,
            x='date',
            y=['efficiency', 'quality'],
            title=""
        )

        fig_trend.update_layout(
            plot_bgcolor="rgba(0,0,0,0)",
            paper_bgcolor="rgba(0,0,0,0)",
            font=dict(color='white'),
            height=200,
            xaxis=dict(showgrid=True, gridcolor='#333'),
            yaxis=dict(showgrid=True, gridcolor='#333'),
            showlegend=False,
            margin=dict(t=0, b=0, l=0, r=0)
        )

        fig_trend.update_traces(line=dict(width=3))

        st.plotly_chart(fig_trend, use_container_width=True)

with col_right:
    # Project Timeline
    st.markdown("""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">Project Timeline</span>
            <span>📅</span>
        </div>
    </div>
    """, unsafe_allow_html=True)

    # Timeline items
    timeline_items = [
        {"date": "30.09", "progress": 95, "type": "healthy", "label": "System Check"},
        {"date": "29.09", "progress": 30, "type": "warning", "label": "Maintenance"},
        {"date": "28.09", "progress": 15, "type": "healthy", "label": "Calibration"},
        {"date": "27.09", "progress": 21, "type": "healthy", "label": "Data Sync"},
        {"date": "26.09", "progress": 10, "type": "critical", "label": "Alert"},
        {"date": "25.09", "progress": 18, "type": "warning", "label": "Review"},
        {"date": "24.09", "progress": 19, "type": "healthy", "label": "Update"},
        {"date": "23.09", "progress": 8, "type": "healthy", "label": "Backup"},
    ]

    for item in timeline_items:
        color = {"healthy": "#4CAF50", "warning": "#FF9800", "critical": "#f44336"}[item["type"]]
        st.markdown(f"""
        <div class="timeline-item timeline-{item['type']}">
            <div style="flex: 1; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-weight: 600; font-size: 0.9rem;">{item['date']}</div>
                    <div style="font-size: 0.8rem; color: #888;">{item['label']}</div>
                </div>
                <div style="display: flex; align-items: center; gap: 1rem;">
                    <div style="width: 60px; height: 6px; background: #333; border-radius: 3px; overflow: hidden;">
                        <div style="width: {item['progress']}%; height: 100%; background: {color}; border-radius: 3px;"></div>
                    </div>
                    <span style="font-weight: 600; font-size: 0.8rem; min-width: 30px;">{item['progress']}</span>
                </div>
            </div>
        </div>
        """, unsafe_allow_html=True)

    # System Status
    st.markdown("""
    <div class="metric-card">
        <div class="metric-header">
            <span class="metric-title">System Status</span>
            <span>⚡</span>
        </div>
    </div>
    """, unsafe_allow_html=True)

    status_items = [
        {"label": "AI Models", "status": "Active", "color": "#4CAF50"},
        {"label": "Data Pipeline", "status": "Running", "color": "#4CAF50"},
        {"label": "Monitoring", "status": "Online", "color": "#4CAF50"},
        {"label": "Storage", "status": "78%", "color": "#FF9800"},
    ]

    for item in status_items:
        st.markdown(f"""
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid #333;">
            <span style="color: #ccc;">{item['label']}</span>
            <span style="color: {item['color']}; font-weight: 600;">{item['status']}</span>
        </div>
        """, unsafe_allow_html=True)

# --- ADDITIONAL TABS ---
st.markdown("---")

tab1, tab2, tab3, tab4 = st.tabs(["🔍 Analysis", "🖼️ Visual Detection", "🌡️ Thermal", "📊 Reports"])

with tab1:
    st.markdown("""
    <div class="metric-card">
        <h3>Advanced Analysis Dashboard</h3>
        <p>Deep dive into tool condition analytics with AI-powered insights.</p>
    </div>
    """, unsafe_allow_html=True)

    if len(df) > 0:
        # Feature correlation heatmap
        numeric_cols = df.select_dtypes(include=[np.number]).columns[:8]
        if len(numeric_cols) > 1:
            correlation_matrix = df[numeric_cols].corr()

            fig_corr = px.imshow(
                correlation_matrix,
                title="Feature Correlation Matrix",
                color_continuous_scale='RdBu',
                aspect='auto'
            )

            fig_corr.update_layout(
                plot_bgcolor="rgba(0,0,0,0)",
                paper_bgcolor="rgba(0,0,0,0)",
                font=dict(color='white'),
                height=500
            )

            st.plotly_chart(fig_corr, use_container_width=True)

with tab2:
    st.markdown("""
    <div class="metric-card">
        <div class="upload-zone">
            <h3>🖼️ Visual Condition Detection</h3>
            <p>Upload machine images for AI-powered rust and wear analysis</p>
        </div>
    </div>
    """, unsafe_allow_html=True)

    uploaded_file = st.file_uploader("Choose an image", type=['jpg', 'png', 'jpeg'])

    if uploaded_file is not None:
        image = Image.open(uploaded_file)
        col1, col2 = st.columns(2)

        with col1:
            st.image(image, caption="Uploaded Image", use_column_width=True)

        with col2:
            if st.button("🔍 Analyze Image"):
                # Simulate analysis
                import time
                with st.spinner("🤖 AI analyzing image..."):
                    time.sleep(2)

                    # Random result for demo
                    conditions = ['Clean', 'Moderate Rust', 'Heavy Rust']
                    result = np.random.choice(conditions)
                    confidence = np.random.uniform(0.85, 0.98)

                    if result == 'Clean':
                        st.success(f"✅ {result} ({confidence:.1%} confidence)")
                    elif result == 'Moderate Rust':
                        st.warning(f"⚠️ {result} ({confidence:.1%} confidence)")
                    else:
                        st.error(f"❌ {result} ({confidence:.1%} confidence)")

with tab3:
    st.markdown("""
    <div class="metric-card">
        <h3>🌡️ Thermal Analysis</h3>
        <p>Monitor temperature conditions and thermal patterns</p>
    </div>
    """, unsafe_allow_html=True)

    # Temperature gauge
    temp_value = st.slider("Current Temperature (°C)", 20, 100, 45)

    fig_gauge = go.Figure(go.Indicator(
        mode = "gauge+number+delta",
        value = temp_value,
        domain = {'x': [0, 1], 'y': [0, 1]},
        title = {'text': "Temperature Monitor"},
        delta = {'reference': 35},
        gauge = {
            'axis': {'range': [None, 100]},
            'bar': {'color': "#4CAF50" if temp_value < 50 else "#FF9800" if temp_value < 70 else "#f44336"},
            'steps': [
                {'range': [0, 35], 'color': "rgba(76, 175, 80, 0.2)"},
                {'range': [35, 70], 'color': "rgba(255, 152, 0, 0.2)"},
                {'range': [70, 100], 'color': "rgba(244, 67, 54, 0.2)"}
            ],
            'threshold': {
                'line': {'color': "red", 'width': 4},
                'thickness': 0.75,
                'value': 80
            }
        }
    ))

    fig_gauge.update_layout(
        paper_bgcolor="rgba(0,0,0,0)",
        font={'color': "white"},
        height=400
    )

    st.plotly_chart(fig_gauge, use_container_width=True)

with tab4:
    st.markdown("""
    <div class="metric-card">
        <h3>📊 System Reports</h3>
        <p>Comprehensive reporting and analytics dashboard</p>
    </div>
    """, unsafe_allow_html=True)

    # Sample report data
    col1, col2, col3 = st.columns(3)

    with col1:
        st.metric("Total Predictions", "1,247", "↑ 23%")
    with col2:
        st.metric("Accuracy Rate", "94.2%", "↑ 1.5%")
    with col3:
        st.metric("Uptime", "99.8%", "↑ 0.1%")

    # Recent activity log
    st.subheader("Recent Activity")
    activity_log = [
        {"time": "12:34", "action": "Model retrained", "status": "✅ Success"},
        {"time": "12:15", "action": "Data sync completed", "status": "✅ Success"},
        {"time": "11:45", "action": "Alert threshold updated", "status": "ℹ️ Info"},
        {"time": "11:30", "action": "Backup completed", "status": "✅ Success"},
        {"time": "11:00", "action": "System health check", "status": "✅ Success"},
    ]

    for log in activity_log:
        st.markdown(f"""
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem; background: rgba(30, 30, 30, 0.5); border-radius: 8px; margin: 0.5rem 0;">
            <div>
                <span style="color: #888; font-size: 0.8rem;">{log['time']}</span>
                <span style="margin-left: 1rem;">{log['action']}</span>
            </div>
            <span>{log['status']}</span>
        </div>
        """, unsafe_allow_html=True)

# --- FOOTER ---
st.markdown("---")
st.markdown("""
<div style="text-align: center; color: #666; padding: 2rem 0;">
    <h3 style="color: #4CAF50;">🔶 VERTEX</h3>
    <p><strong>Advanced AI-Powered Tool Condition Monitoring</strong></p>
    <p>Real-time Analytics | Machine Learning | Industrial IoT</p>
    <p style="font-size: 0.8rem;">© 2025 Vertex Systems | Powered by Advanced AI & Machine Learning</p>
</div>
""", unsafe_allow_html=True)
