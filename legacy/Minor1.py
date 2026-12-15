# 1. IMPORT NECESSARY LIBRARIES
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, classification_report
import matplotlib.pyplot as plt
import seaborn as sns

# 2. LOAD THE DATA
print("Loading data...")
try:
    df = pd.read_csv('tool_wear_dataset.csv')
except FileNotFoundError:
    print("Error: 'tool_wear_dataset.csv' not found.")
    print("Please download it from Kaggle and place it in the same folder as this script.")
    exit()

print("Data loaded successfully. Here's a preview:")
print(df.head())
print("\nDataset Info:")
df.info()

# 3. PREPARE THE DATA FOR MACHINE LEARNING
print("\nPreparing data for ML model...")

# Select the features we want to use. We'll use only the vibration features.
# The columns are named Vib_Feature_1, Vib_Feature_2, etc.
vibration_feature_columns = [f'Vib_Feature_{i}' for i in range(1, 6)] 
X = df[vibration_feature_columns]

# The target variable is the 'Wear_Class' column.
y = df['Wear_Class']

print(f"\nUsing the following {len(vibration_feature_columns)} vibration features:")
print(vibration_feature_columns)
print(f"\nTarget classes (Tool Condition): {y.unique().tolist()}")

# Check for missing values
if X.isnull().sum().sum() > 0:
    print("\nWarning: Missing values detected. Filling with the mean.")
    X = X.fillna(X.mean())

# 4. SPLIT DATA AND SCALE FEATURES
# Split the data into training and testing sets (80% train, 20% test)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

# It's good practice to scale features for many ML models.
# This standardizes the features to have a mean of 0 and a standard deviation of 1.
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)

# 5. TRAIN THE MACHINE LEARNING MODEL
print("\nTraining the Random Forest model...")
# Initialize and train the classifier
model = RandomForestClassifier(n_estimators=100, random_state=42, class_weight='balanced')
model.fit(X_train_scaled, y_train)
print("Model training complete.")

# 6. EVALUATE THE MODEL
print("\nEvaluating the model...")
# Make predictions on the scaled test data
y_pred = model.predict(X_test_scaled)

# Calculate accuracy
accuracy = accuracy_score(y_test, y_pred)
print(f"Model Accuracy: {accuracy * 100:.2f}%")

# Display the detailed classification report
print("\nClassification Report:")
print(classification_report(y_test, y_pred))

# 7. VISUALIZE THE CONFUSION MATRIX
print("\nGenerating Confusion Matrix...")
cm = confusion_matrix(y_test, y_pred)

plt.figure(figsize=(8, 6))
# Get the unique class labels in the correct order for the heatmap
class_labels = model.classes_
sns.heatmap(cm, annot=True, fmt='d', cmap='Blues', xticklabels=class_labels, yticklabels=class_labels)
plt.title('Confusion Matrix for Tool Wear Prediction')
plt.xlabel('Predicted Label')
plt.ylabel('True Label')
plt.show()
# (Add this to the end of your training script)

# 8. SAVE THE MODEL AND SCALER FOR DEPLOYMENT
import joblib

print("\nSaving model and scaler to disk...")
# Save the trained model to a file
joblib.dump(model, 'tool_wear_model.joblib')

# Save the scaler to a file
joblib.dump(scaler, 'scaler.joblib')

print("Model and scaler saved successfully.")

# BONUS: Plot and save Feature Importances
print("Generating Feature Importance plot...")
importances = model.feature_importances_
feature_names = X.columns
feature_importance_df = pd.DataFrame({'feature': feature_names, 'importance': importances})
feature_importance_df = feature_importance_df.sort_values(by='importance', ascending=False)

plt.figure(figsize=(10, 6))
sns.barplot(x='importance', y='feature', data=feature_importance_df)
plt.title('Feature Importance for Tool Wear Prediction')
plt.xlabel('Importance')
plt.ylabel('Vibration Feature')
plt.tight_layout()
plt.savefig('feature_importance.png') # Save the plot
plt.show()
# (Add this to the end of your training script after saving the model)

# 8. --- GENERATE AND SAVE VISUALIZATIONS FOR THE APP ---

print("\nGenerating visualizations for the web app...")

# A. CONFUSION MATRIX PLOT
cm = confusion_matrix(y_test, y_pred)
class_labels = model.classes_
plt.figure(figsize=(8, 6))
sns.heatmap(cm, annot=True, fmt='d', cmap='Blues', xticklabels=class_labels, yticklabels=class_labels)
plt.title('Confusion Matrix: Actual vs. Predicted Wear')
plt.xlabel('Predicted Label')
plt.ylabel('True Label')
plt.savefig('confusion_matrix.png') # Save the plot
print("Saved confusion_matrix.png")

# B. FEATURE DISTRIBUTION PLOT
# This shows how the vibration data differs between healthy and worn tools
df_test = pd.DataFrame(X_test, columns=X.columns)
df_test['Wear_Class'] = y_test

plt.figure(figsize=(12, 8))
# We will plot the distributions for the 2 most important features
most_important_features = model.feature_importances_.argsort()[-2:][::-1]
feature_names = X.columns

for i, feature_index in enumerate(most_important_features):
    feature_name = feature_names[feature_index]
    plt.subplot(2, 1, i+1)
    sns.kdeplot(data=df_test, x=feature_name, hue='Wear_Class', fill=True, palette='viridis', common_norm=False)
    plt.title(f'Distribution of {feature_name} by Tool Condition')

plt.tight_layout()
plt.savefig('feature_distributions.png') # Save the plot
print("Saved feature_distributions.png")

# Also, regenerate the feature importance plot if you haven't already
importances = model.feature_importances_
feature_importance_df = pd.DataFrame({'feature': feature_names, 'importance': importances}).sort_values('importance', ascending=False)
plt.figure(figsize=(10, 6))
sns.barplot(x='importance', y='feature', data=feature_importance_df)
plt.title('Feature Importance for Tool Wear Prediction')
plt.savefig('feature_importance.png')
print("Saved feature_importance.png")