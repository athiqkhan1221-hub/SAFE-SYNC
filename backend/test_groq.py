
from groq_service import ask_groq

try:
    answer = ask_groq("Hello! Are you working?")
    print("Groq connection successful!")
    print("AI Response:", answer)

except Exception as e:
    print("Groq connection failed:", str(e))
