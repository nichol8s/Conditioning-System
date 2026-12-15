import streamlit as st
import pandas as pd
import joblib
import plotly.express as px

# --- PAGE CONFIGURATION ---
st.set_page_config(
    page_title="VibraSense | Tool Wear Predictor",
    page_icon="🔧",
    layout="wide"
)

# --- LOAD MODEL AND SCALER ---
try:
    model = joblib.load('tool_wear_model.joblib')
    scaler = joblib.load('scaler.joblib')
except FileNotFoundError:
    st.error("Model/scaler not found. Run the training script first.")
    st.stop()

# --- SIDEBAR FOR USER INPUT ---
st.sidebar.header("Input Vibration Features")
def user_input_features():
    # ... (user input sliders remain the same as before)
    vib_1 = st.sidebar.slider('Vibration Feature 1 (RMS)', -15.0, 15.0, 0.5, 0.1)
    vib_2 = st.sidebar.slider('Vibration Feature 2 (Peak)', -20.0, 20.0, 1.2, 0.1)
    vib_3 = st.sidebar.slider('Vibration Feature 3 (Kurtosis)', -25.0, 25.0, -0.8, 0.1)
    vib_4 = st.sidebar.slider('Vibration Feature 4 (Skewness)', -10.0, 10.0, 0.1, 0.1)
    vib_5 = st.sidebar.slider('Vibration Feature 5 (Crest Factor)', 0.0, 50.0, 5.0, 0.1)
    
    data = {'Vib_Feature_1': vib_1, 'Vib_Feature_2': vib_2, 'Vib_Feature_3': vib_3,
            'Vib_Feature_4': vib_4, 'Vib_Feature_5': vib_5}
    features = pd.DataFrame(data, index=[0])
    return features

input_df = user_input_features()

# --- MAIN PAGE LAYOUT ---
st.title("🔧 VibraSense: AI Lathe Tool Condition Predictor")
st.write("This app uses a machine learning model to predict lathe tool wear from vibration sensor data.")

# Create tabs for the app
tab1, tab2 = st.tabs(["Live Predictor", "📊 Model Performance Analysis"])

# --- TAB 1: LIVE PREDICTOR ---
with tab1:
    st.header("Predict Tool Condition in Real-Time")
    
    col1, col2 = st.columns([1, 2])
    
    with col1:
        st.subheader("Your Input Values")
        st.dataframe(input_df, hide_index=True)

        if st.button("Predict Tool Condition", type="primary"):
            # Scale input and predict
            input_scaled = scaler.transform(input_df)
            prediction = model.predict(input_scaled)
            prediction_proba = model.predict_proba(input_scaled)

            # Display prediction
            st.subheader("Prediction Result")
            conditions = {'Healthy': ('green', '✅'), 'Moderate': ('orange', '⚠️'), 'Worn': ('red', '❌')}
            result_condition = prediction[0]
            color, emoji = conditions.get(result_condition, ('black', ''))
            st.markdown(f"## Tool is **<span style='color:{color};'>{result_condition}</span>** {emoji}", unsafe_allow_html=True)

    with col2:
        if 'prediction_proba' in locals():
            st.subheader("Prediction Confidence")
            proba_df = pd.DataFrame(prediction_proba, columns=model.classes_, index=['Probability']).T
            proba_df.index.name = "Tool Condition"
            
            # Create a bar chart with Plotly
            fig = px.bar(proba_df, y='Probability', x=proba_df.index,
                         title="Confidence for Each Condition", text_auto='.2%',
                         color=proba_df.index,
                         color_discrete_map={'Healthy':'green', 'Moderate':'orange', 'Worn':'red'})
            fig.update_layout(yaxis_title="Confidence", xaxis_title="Tool Condition", showlegend=False)
            st.plotly_chart(fig, use_container_width=True)

# --- TAB 2: MODEL PERFORMANCE ANALYSIS ---
with tab2:
    st.header("How Does the Model Work?")
    st.write("These graphs show the results from testing the model on real data it has never seen before.")

    st.subheader("1. Feature Distributions: The 'Fingerprint' of Tool Wear")
    st.image('feature_distributions.png')
    st.markdown("""
    **What it is:** This plot shows how the values of the most important vibration features are distributed for each tool condition.
    - **How to read it:** Each colored curve represents a tool condition (e.g., green for 'Healthy'). The height of the curve shows how common a certain value is for that condition.
    - **What it tells you:** Notice how the curves for `Healthy`, `Moderate`, and `Worn` have different shapes and peaks. For `Vib_Feature_3`, the 'Worn' tools have values that are clearly different from 'Healthy' tools. **This separation is what allows the machine learning model to tell them apart.**
    """)

    st.subheader("2. Confusion Matrix: The Model's Scorecard")
    st.image('confusion_matrix.png')
    st.markdown("""
    **What it is:** A table that compares the model's predictions to the actual truth.
    - **How to read it:** The diagonal numbers (top-left to bottom-right) are **correct predictions**. Any numbers off the diagonal are **mistakes**.
    - **What it tells you:** Our model is highly accurate, with almost all predictions on the diagonal. For example, it correctly identified 'Worn' tools many times and only confused them with 'Moderate' tools a few times. Crucially, it never mistook a 'Worn' tool for a 'Healthy' one.
    """)

    st.subheader("3. Feature Importance: The Most Powerful Clues")
    st.image('feature_importance.png')
    st.markdown("""
    **What it is:** A ranking of which vibration features were most useful for the model when making a prediction.
    - **How to read it:** Features with longer bars are more important.
    - **What it tells you:** This shows that `Vib_Feature_3` (Kurtosis) and `Vib_Feature_5` (Crest Factor) were the strongest indicators of tool wear in the dataset. This gives engineers a clue about which physical properties of vibration are most critical to monitor.
    """)